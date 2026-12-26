import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { useWindowsStore } from "@/stores/use-windows-store.ts";
import type { GeoMapWindowItem, TextPlacesReference } from "@/types/global.ts";

export const dataListsMapTitle = "Data lists map";

export function useTextPlacesMap() {
	const dataListMapStore = useDataListMapStore();
	const windowsStore = useWindowsStore();

	function findMapWindow() {
		return [...windowsStore.registry.values()].find(
			(window) => window.targetType === "WMap" && window.params.endpoint === "data_markers",
		);
	}

	/** Shows all places of a text on the shared data lists map, optionally highlighting one. */
	function openTextPlacesMap(text: TextPlacesReference, placeId = "") {
		dataListMapStore.showTextPlaces(text);

		const mapWindow = findMapWindow();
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

	function findEnabledLayerId(textId: string): string | undefined {
		return Object.entries(dataListMapStore.textPlaces).find(
			([, places]) => places.textId === textId && places.enabled,
		)?.[0];
	}

	function isShownOnMap(textId: string): boolean {
		return findMapWindow() != null && findEnabledLayerId(textId) != null;
	}

	function toggleTextPlacesMap(text: TextPlacesReference) {
		const layerId = findEnabledLayerId(text.textId);
		if (layerId != null && isShownOnMap(text.textId)) dataListMapStore.toggleLayer(layerId);
		else openTextPlacesMap(text);
	}

	return { isShownOnMap, openTextPlacesMap, toggleTextPlacesMap };
}
