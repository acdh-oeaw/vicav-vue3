// @vitest-environment nuxt
import { describe, expect, it, vi } from "vitest";
import WinBox from "winbox";

import type { OpenWindowItem } from "@/types/global.ts";

import {
	applyWindowControls,
	defineWindowControl,
	getWindowControlStates,
	type WindowControl,
} from "./window-controls.ts";

function createWindow() {
	const winbox = new WinBox({ title: "Text" });
	const window = {
		id: "text",
		label: "Text",
		targetType: "Text",
		params: { textId: "one" },
		winbox,
	} as unknown as OpenWindowItem;
	const bar = (winbox.dom as HTMLElement).querySelector(".wb-control")!;
	return {
		apply(controls: Array<WindowControl>) {
			applyWindowControls(window, getWindowControlStates(window, controls));
		},
		/** All controls, including the ones of WinBox. */
		all: () => [...bar.children] as Array<HTMLElement>,
		titles: () =>
			[...bar.querySelectorAll<HTMLElement>("[class*='wb-control-']")].map(({ title }) => title),
	};
}

function control(id: string, order: number, options: Partial<WindowControl> = {}) {
	return defineWindowControl({
		id,
		targetTypes: ["Text"],
		className: "wb-map",
		order,
		title: id,
		click: vi.fn(),
		...options,
	});
}

describe("window controls", () => {
	it("keeps the order in front of the WinBox buttons when controls appear late", () => {
		const window = createWindow();
		const builtInCount = window.all().length;
		const [first, second, third] = [control("a", 1), control("b", 2), control("c", 3)];
		window.apply([second]);
		window.apply([third, second]);
		window.apply([third, second, first]);
		window.apply([third, second, first]);
		expect(window.titles()).toEqual(["a", "b", "c"]);
		expect(
			window
				.all()
				.slice(0, 3)
				.map(({ title }) => title),
		).toEqual(["a", "b", "c"]);
		expect(window.all()).toHaveLength(builtInCount + 3);
	});

	it("only shows visible controls of the target type and removes hidden ones", () => {
		const window = createWindow();
		let isVisible = true;
		const controls = [
			control("a", 1, { isVisible: () => isVisible }),
			control("b", 2),
			control("list", 3, { targetTypes: ["DataList"] }),
		];
		window.apply(controls);
		expect(window.titles()).toEqual(["a", "b"]);
		isVisible = false;
		window.apply(controls);
		expect(window.titles()).toEqual(["b"]);
	});

	it("updates title and state of switches, but does not mark plain buttons as such", () => {
		const window = createWindow();
		let isActive = false;
		const controls = [
			control("switch", 1, { isActive: () => isActive, title: () => (isActive ? "Off" : "On") }),
			control("button", 2),
		];
		window.apply(controls);
		const [switchElement, buttonElement] = window.all();
		expect(switchElement!.title).toBe("On");
		expect(switchElement!.getAttribute("aria-pressed")).toBe("false");
		isActive = true;
		window.apply(controls);
		expect(switchElement!.title).toBe("Off");
		expect(switchElement!.getAttribute("aria-pressed")).toBe("true");
		expect(switchElement!.classList.contains("wb-map-active")).toBe(true);
		expect(buttonElement!.hasAttribute("aria-pressed")).toBe(false);
	});
});
