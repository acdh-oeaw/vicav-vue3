import { onScopeDispose } from "vue";

import { useTextPlacesMap } from "@/composables/use-text-places-map.ts";
import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { useWindowsStore } from "@/stores/use-windows-store.ts";
import { defineWindowControl } from "@/utils/window-controls.ts";

/** Adds a map switch to the title bar of all text windows which refer to gazetteer places. */
export function useTextPlacesWindowControl() {
	const dataListMapStore = useDataListMapStore();
	const { registerWindowControl } = useWindowsStore();
	const { isShownOnMap, toggleTextPlacesMap } = useTextPlacesMap();

	const unregister = registerWindowControl(
		defineWindowControl({
			id: "text-places-map",
			targetTypes: ["Text"],
			className: "wb-map",
			order: 10,
			title: ({ params }) => (isShownOnMap(params.textId) ? "Remove from map" : "Show on map"),
			isVisible: ({ params }) => dataListMapStore.hasTextPlaces(params.textId),
			isActive: ({ params }) => isShownOnMap(params.textId),
			click({ label, params }) {
				toggleTextPlacesMap({ textId: params.textId, title: label });
			},
		}),
	);
	onScopeDispose(unregister);
}
