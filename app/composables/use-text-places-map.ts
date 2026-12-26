import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { useWindowsStore } from "@/stores/use-windows-store.ts";
import type { GeoMapWindowItem, TextPlacesReference } from "@/types/global.ts";

export const dataListsMapTitle = "Data lists map";

export function useTextPlacesMap() {
	const dataListMapStore = useDataListMapStore();
	const windowsStore = useWindowsStore();

	/** Shows all places of a text on the shared data lists map, optionally highlighting one. */
	function openTextPlacesMap(text: TextPlacesReference, placeId = "") {
		dataListMapStore.showTextPlaces(text);

		const mapWindow = [...windowsStore.registry.values()].find(
			(window) => window.targetType === "WMap" && window.params.endpoint === "data_markers",
		);
		const params = mapWindow?.params as GeoMapWindowItem["params"] | undefined;
		windowsStore.openWindow({
			targetType: "WMap",
			title: mapWindow?.label ?? dataListsMapTitle,
			params: {
				...params,
				endpoint: "data_markers",
				queryString: placeId,
				textPlaces: dataListMapStore.textPlacesReferences,
			},
		});
	}

	return { openTextPlacesMap };
}
