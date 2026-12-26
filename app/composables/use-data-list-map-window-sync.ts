import { computed, watch } from "vue";

import { dataListsMapTitle } from "@/composables/use-text-places-map.ts";
import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { useWindowsStore } from "@/stores/use-windows-store.ts";
import type { OpenWindowItem } from "@/types/global.ts";

export function useDataListMapWindowSync() {
	const dataListMapStore = useDataListMapStore();
	const windowsStore = useWindowsStore();
	const mapWindow = computed(() =>
		[...windowsStore.registry.values()].find(
			(window): window is Extract<OpenWindowItem, { targetType: "WMap" }> =>
				window.targetType === "WMap" && window.params.endpoint === "data_markers",
		),
	);
	const initialEnabledApplied = new Set<string>();
	const registeredTexts = new Set<string>();

	watch(
		[() => dataListMapStore.layers, mapWindow],
		([layerRecord, window], [previousLayers]) => {
			const layers = Object.values(layerRecord);
			const newlyEnabled =
				previousLayers &&
				layers.some(
					(layer) =>
						!dataListMapStore.textPlaces[layer.id] &&
						layer.enabled !== false &&
						previousLayers[layer.id]?.enabled !== true,
				);
			if (window) {
				if (
					layers.length > 0 &&
					window.params.enabledDatasets &&
					!initialEnabledApplied.has(window.id)
				) {
					initialEnabledApplied.add(window.id);
					dataListMapStore.applyInitialEnabled(window.params.enabledDatasets);
				}
				// Layers are not part of the persisted window state, only the texts they come from.
				for (const text of window.params.textPlaces ?? []) {
					if (!registeredTexts.has(`${window.id}:${text.textId}`)) {
						registeredTexts.add(`${window.id}:${text.textId}`);
						if (!dataListMapStore.textPlacesReferences.some(({ textId }) => textId === text.textId))
							dataListMapStore.showTextPlaces(text);
					}
				}
				const textPlaces = dataListMapStore.textPlacesReferences;
				const mergedLayers = dataListMapStore.mergeMapLayers(window.params.dataListLayers);
				if (
					JSON.stringify(window.params.dataListLayers) !== JSON.stringify(mergedLayers) ||
					JSON.stringify(window.params.textPlaces ?? []) !== JSON.stringify(textPlaces)
				) {
					windowsStore.updateWindowParams(window.id, {
						...window.params,
						dataListLayers: mergedLayers,
						textPlaces: textPlaces.length > 0 ? textPlaces : undefined,
					});
				}
				if (newlyEnabled) windowsStore.arrangeDataListsAndMap();
			} else if (newlyEnabled) {
				windowsStore.addWindow({
					targetType: "WMap",
					title: dataListsMapTitle,
					params: { endpoint: "data_markers", queryString: "", dataListLayers: layers },
				});
				windowsStore.arrangeDataListsAndMap();
			}
		},
		{ immediate: true },
	);
}
