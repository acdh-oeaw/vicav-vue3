// @vitest-environment nuxt
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, reactive } from "vue";

import type { WindowRegistry, WindowState } from "@/stores/use-windows-store.ts";
import type { OpenWindowItem, TextPlacesReference } from "@/types/global.ts";
import { getWindowControlStates, type WindowControl } from "@/utils/window-controls.ts";

import { useTextPlacesWindowControl } from "./use-text-places-window-control.ts";

interface TextPlacesLayer extends TextPlacesReference {
	enabled: boolean;
}

const stores = vi.hoisted(() => {
	const unregister = vi.fn();
	return {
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
			unregister,
			registerWindowControl: vi.fn((_control: WindowControl) => unregister),
		},
	};
});
vi.mock("@/stores/use-data-list-map-store.ts", () => ({
	useDataListMapStore: () => stores.dataLists,
}));
vi.mock("@/stores/use-windows-store.ts", () => ({ useWindowsStore: () => stores.windows }));

function textWindow(textId: string) {
	return {
		id: textId,
		label: "Place names",
		targetType: "Text",
		params: { textId },
	} as unknown as OpenWindowItem;
}

describe("text places window control", () => {
	beforeEach(() => {
		stores.dataLists = reactive({ ...stores.dataLists, textPlaces: {} });
		stores.windows.registry = reactive(new Map()) as WindowRegistry;
		stores.windows.unregister.mockReset();
		stores.windows.openWindow.mockReset();
		stores.windows.openWindow.mockImplementation((state) => {
			stores.windows.registry.set("map", { id: "map", ...state } as unknown as OpenWindowItem);
		});
	});

	it("is only shown for texts with places and switches their layer", () => {
		const scope = effectScope();
		scope.run(useTextPlacesWindowControl);
		const control = stores.windows.registerWindowControl.mock.lastCall![0];
		const getState = (textId: string) => getWindowControlStates(textWindow(textId), [control])[0];
		expect(getState("other")).toBeUndefined();
		expect(getState("places")).toMatchObject({ isActive: false, title: "Show on map" });

		getState("places")!.click();
		expect(getState("places")).toMatchObject({ isActive: true, title: "Remove from map" });
		getState("places")!.click();
		expect(getState("places")).toMatchObject({ isActive: false });
		expect(stores.windows.openWindow).toHaveBeenCalledTimes(1);

		getState("places")!.click();
		expect(getState("places")).toMatchObject({ isActive: true });
		stores.windows.registry.delete("map");
		expect(getState("places")).toMatchObject({ isActive: false });

		expect(stores.windows.unregister).not.toHaveBeenCalled();
		scope.stop();
		expect(stores.windows.unregister).toHaveBeenCalledTimes(1);
	});
});
