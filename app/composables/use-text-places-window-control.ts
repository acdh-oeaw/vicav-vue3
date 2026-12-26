import { watch } from "vue";

import { useTextPlacesMap } from "@/composables/use-text-places-map.ts";
import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { useWindowsStore } from "@/stores/use-windows-store.ts";

/** Adds a map switch to the title bar of all text windows which refer to gazetteer places. */
export function useTextPlacesWindowControl() {
	const dataListMapStore = useDataListMapStore();
	const windowsStore = useWindowsStore();
	const { isShownOnMap, toggleTextPlacesMap } = useTextPlacesMap();

	watch(
		() =>
			[...windowsStore.registry.values()].flatMap((window) =>
				window.targetType === "Text" && dataListMapStore.hasTextPlaces(window.params.textId)
					? [{ window, isShown: isShownOnMap(window.params.textId) }]
					: [],
			),
		(textWindows) => {
			for (const { window, isShown } of textWindows) {
				const element = window.winbox.dom as HTMLElement;
				if (element.querySelector(".wb-map") == null) {
					window.winbox.addControl({
						index: 0,
						class: "wb-map",
						click() {
							toggleTextPlacesMap({ textId: window.params.textId, title: window.label });
						},
					});
				}
				const control = element.querySelector<HTMLElement>(".wb-map");
				if (control == null) continue;
				control.classList.toggle("wb-map-active", isShown);
				control.setAttribute("aria-pressed", String(isShown));
				control.title = isShown ? "Remove from map" : "Show on map";
			}
		},
		{ immediate: true },
	);
}
