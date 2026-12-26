import { useQueries } from "@tanstack/vue-query";
import type { Feature, Point } from "geojson";

import type { GeoTargetTypeParameters, MarkerProperties } from "@/lib/api-client";
import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { getGazetteerMarkers } from "@/utils/gazetteer-markers.ts";
import { markerTypeFromEndpoint } from "@/utils/marker-type.ts";

type GeoMarkerLayerParameters = Omit<Required<GeoTargetTypeParameters>, "endpoint"> & {
	endpoint: GeoTargetTypeParameters["endpoint"] | "gazetteer";
};

export function useGeoMarkerLayers(
	queries: MaybeRef<Array<GeoMarkerLayerParameters>>,
	options?: { enabled?: boolean },
) {
	const api = useApiClient();
	const dataListMapStore = useDataListMapStore();

	return useQueries({
		queries: computed(() => {
			return toRef(queries).value.map((params) => {
				return {
					enabled: options?.enabled,
					queryKey: ["get-markers", params] as const,
					async queryFn() {
						const { endpoint, queryString, queryParams, scope } = params;

						let response;

						switch (endpoint) {
							case "gazetteer": {
								return getGazetteerMarkers(await dataListMapStore.loadGazetteer(), {
									placeId: queryString,
								});
							}
							case "bibl_markers_tei":
								response = await api.vicav.getMarkers(
									{ query: queryString, scope: scope },
									{ headers: { accept: "application/json" } },
								);
								break;
							case "compare_markers":
								response = await api.vicav.getCompareMarkers(
									{
										type: queryParams.type!,
										ids: queryParams.ids!,
										...queryParams,
									},
									{
										headers: { accept: "application/json" },
									},
								);
								break;
							case "data_markers":
							case "dict_markers":
							case "feature_markers":
							case "profile_markers":
							case "sample_markers":
							default:
								response = await api.vicav.getGeoMarkers(markerTypeFromEndpoint(endpoint), {
									headers: { accept: "application/json" },
								});
								break;
						}

						return response.data as Array<Feature<Point, MarkerProperties>>;
					},
				};
			});
		}),
	});
}
