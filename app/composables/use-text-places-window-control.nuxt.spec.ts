// @vitest-environment nuxt
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, reactive } from "vue";

import type { WindowRegistry, WindowState } from "@/stores/use-windows-store.ts";
import type { OpenWindowItem, TextPlacesReference } from "@/types/global.ts";

import { useTextPlacesWindowControl } from "./use-text-places-window-control.ts";

interface TextPlacesLayer extends TextPlacesReference {
	enabled: boolean;
}

const stores = vi.hoisted(() => ({
	dataLists: {
		textPlaces: {},
		textPlacesReferences: [] as Array<TextPlacesReference>,
		hasTextPlaces: (textId: string) => textId === "places",
		showTextPlaces(
			this: { textPlaces: Record<string, TextPlacesLayer> },
			text: TextPlacesReference,
		) {
			this.textPlaces.layer = { ...text, enabled: true };
		},
		toggleLayer(this: { textPlaces: Record<string, TextPlacesLayer> }, id: string) {
			const layer = this.textPlaces[id]!;
			layer.enabled = !layer.enabled;
		},
	},
	windows: {
		registry: new Map() as WindowRegistry,
		openWindow: vi.fn<(state: WindowState) => void>(),
	},
}));
vi.mock("@/stores/use-data-list-map-store.ts", () => ({
	useDataListMapStore: () => stores.dataLists,
}));
vi.mock("@/stores/use-windows-store.ts", () => ({ useWindowsStore: () => stores.windows }));

function textWindow(textId: string) {
	const dom = document.createElement("div");
	const addControl = vi.fn((control: { class: string; click: () => void }) => {
		const element = document.createElement("span");
		element.className = control.class;
		element.addEventListener("click", control.click);
		dom.prepend(element);
	});
	const window = {
		id: textId,
		label: "Place names",
		targetType: "Text",
		params: { textId },
		winbox: { dom, addControl },
	} as unknown as OpenWindowItem;
	return { addControl, dom, window };
}

describe("text places window control", () => {
	beforeEach(() => {
		stores.dataLists = reactive({ ...stores.dataLists, textPlaces: {} });
		stores.windows.registry = reactive(new Map()) as WindowRegistry;
		stores.windows.openWindow.mockReset();
		stores.windows.openWindow.mockImplementation((state) => {
			stores.windows.registry.set("map", { id: "map", ...state } as unknown as OpenWindowItem);
		});
	});

	it("is only added to texts with places and switches their layer", async () => {
		const scope = effectScope();
		scope.run(useTextPlacesWindowControl);
		const places = textWindow("places");
		const other = textWindow("other");
		stores.windows.registry.set("places", places.window);
		stores.windows.registry.set("other", other.window);
		await nextTick();
		expect(other.addControl).not.toHaveBeenCalled();

		const control = places.dom.querySelector<HTMLElement>(".wb-map")!;
		expect(control.getAttribute("aria-pressed")).toBe("false");
		control.click();
		await nextTick();
		expect(control.getAttribute("aria-pressed")).toBe("true");
		expect(control.title).toBe("Remove from map");

		control.click();
		await nextTick();
		expect(control.getAttribute("aria-pressed")).toBe("false");
		expect(stores.windows.openWindow).toHaveBeenCalledTimes(1);

		control.click();
		stores.windows.registry.delete("map");
		await nextTick();
		expect(control.getAttribute("aria-pressed")).toBe("false");
		expect(places.addControl).toHaveBeenCalledTimes(1);
		scope.stop();
	});
});
