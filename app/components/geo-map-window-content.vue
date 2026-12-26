<script lang="ts" setup>
import { keyByToMap } from "@acdh-oeaw/lib";
import type { Feature, Point } from "geojson";
import type Zod from "zod";

import type { MarkerProperties } from "@/components/geo-map.context.ts";
import type { GeoMapToolbarOption } from "@/components/geo-map-toolbar.vue";
import { useDataListWindowToggle } from "@/composables/use-data-list-window-toggle.ts";
import type { GeoTargetTypeParameters } from "@/lib/api-client";
import { useDataListMapStore } from "@/stores/use-data-list-map-store.ts";
import { type DataListMapLayer, type GeoMapSchema, GeoMapSubnavItemSchema } from "@/types/global";

type ItemId = string;
type DataListMarkerFeature = Feature<
	Point,
	Omit<MarkerProperties, "params"> & {
		name: string;
		dataListMapColors?: Array<string>;
		dataListMapMarkers?: Array<DataListMarkerFeature>;
		params: { textId: string };
	}
>;

interface Props {
	title?: string;
	params: Zod.infer<typeof GeoMapSchema>["params"];
}

const props = defineProps<Props>();
const emit = defineEmits<{
	(event: "update:params", params: Props["params"]): void;
}>();
const { title, params } = toRefs(props);
const { data: projectData } = useProjectInfo();
const dataListMapStore = useDataListMapStore();
const { isListOpen, toggleList } = useDataListWindowToggle();

const createId = function (params: Zod.infer<typeof GeoMapSchema>["params"]): ItemId {
	const endpoint = params.endpoint,
		queryString = params.queryString,
		scope = params.scope?.join(",") ?? "",
		queryParams = Object.values(params.queryParams ?? {}).join(",");
	return `${endpoint}:${queryString}:${scope}:${queryParams}`;
};

const isDataListMap = computed(() => params.value.endpoint === "data_markers");
const dataListLayers = computed<Array<DataListMapLayer> | undefined>((previous) => {
	if (!isDataListMap.value) return params.value.dataListLayers;
	const layers = dataListMapStore.mergeMapLayers(params.value.dataListLayers);
	// Keep the array when only other params changed, new markers would reset the map viewport.
	const isUnchanged =
		previous?.length === layers.length && previous.every((layer, index) => layer === layers[index]);
	return isUnchanged ? previous : layers;
});

function getLocationId(coordinates: [number, number]): string {
	return coordinates.join(",");
}

/** Markers are merged by location, so a place is highlighted by its coordinates. */
const highlightedLocationId = computed(() => {
	const placeId = params.value.queryString;
	if (!isDataListMap.value || !placeId) return undefined;
	const place = dataListLayers.value
		?.filter((layer) => layer.id in dataListMapStore.textPlaces && layer.enabled !== false)
		.flatMap((layer) => layer.markers)
		.find((marker) => marker.id === placeId);
	return place && getLocationId(place.coordinates);
});

function getDataListToolbarTitle(title: string): string {
	//TODO: this comes from the list window title set through the projectConfig
	//we should consider changing it, as it may contain a filtered state, not all items
	return title.replace(/^List all\s*/i, "");
}

const itemsById = computed(() => {
	if (dataListLayers.value) {
		return new Map<ItemId, GeoMapToolbarOption>(
			dataListLayers.value.map((layer) => [
				`data-list:${layer.id}`,
				{
					title: getDataListToolbarTitle(layer.title),
					color: layer.color,
					listOpen:
						layer.id in dataListMapStore.records || layer.id in dataListMapStore.textPlaces
							? isListOpen(layer.id)
							: undefined,
				},
			]),
		);
	}
	const items = projectData.value?.projectConfig?.menu?.subnav?.reduce(
		(filtered: Array<Zod.infer<typeof GeoMapSubnavItemSchema>>, item) => {
			const safeParse = GeoMapSubnavItemSchema.safeParse(item);
			if (safeParse.success) {
				safeParse.data.id = createId(safeParse.data.params);
				filtered.push(safeParse.data);
			}
			return filtered;
		},
		[] as Array<Zod.infer<typeof GeoMapSubnavItemSchema>>,
	);
	if (items == null) return new Map<ItemId, Zod.infer<typeof GeoMapSubnavItemSchema>>();
	return keyByToMap(items, (item) => item.id);
});

const id = createId(params.value);
if (!dataListLayers.value && !itemsById.value.has(id)) {
	itemsById.value.set(id, {
		title: params.value.title ?? title.value,
		params: params.value,
	} as Zod.infer<typeof GeoMapSubnavItemSchema>);
}

const selected = ref<Set<ItemId>>(
	new Set(
		dataListLayers.value
			? dataListLayers.value
					.filter((layer) => layer.enabled !== false)
					.map((layer) => `data-list:${layer.id}`)
			: [id],
	),
);

function onSelect(id: ItemId) {
	if (id.startsWith("data-list:")) {
		const mapSyncId = id.slice("data-list:".length);
		if (dataListMapStore.datasets.has(mapSyncId) || mapSyncId in dataListMapStore.textPlaces) {
			dataListMapStore.toggleLayer(mapSyncId);
			return;
		}
	}
	if (selected.value.has(id)) {
		selected.value.delete(id);
	} else {
		selected.value.add(id);
	}
}

watch(
	() =>
		dataListLayers.value?.map((layer) => ({
			id: layer.id,
			enabled: layer.enabled !== false,
		})),
	(layers) => {
		if (layers)
			selected.value = new Set(
				layers.filter((layer) => layer.enabled).map((layer) => `data-list:${layer.id}`),
			);
	},
	{ deep: true, immediate: true },
);

const onMarkerClick = useMarkerClickHandler();

const queries = useGeoMarkerLayers(
	computed(() => {
		if (dataListLayers.value) return [];
		return Array.from(selected.value).map((id) => {
			return (itemsById.value.get(id) as Zod.infer<typeof GeoMapSubnavItemSchema> | undefined)
				?.params as Required<GeoTargetTypeParameters>;
		});
	}),
);

const isLoading = computed(() => {
	return queries.value.some((query) => query.isPending || query.isPlaceholderData);
});

function createDataListMarkerFeature(
	layer: NonNullable<Zod.infer<typeof GeoMapSchema>["params"]["dataListLayers"]>[number],
	marker: (typeof layer.markers)[number],
): DataListMarkerFeature {
	return {
		type: "Feature",
		geometry: { type: "Point", coordinates: marker.coordinates },
		properties: {
			alt: marker.alt ?? marker.label,
			dataListMapColors: [layer.color],
			hitCount: 1,
			label: marker.label,
			name: marker.placeName ?? "Unknown place",
			params: { textId: marker.id },
			targetType: marker.dataType,
			textId: marker.id,
			type: "geo",
		},
	};
}

// TODO: pass as separate feature groups to geo map (?)
const markers = computed<Array<Feature<Point, MarkerProperties>>>(() => {
	if (dataListLayers.value) {
		const locations = new Map<string, Array<DataListMarkerFeature>>();
		for (const layer of dataListLayers.value) {
			if (!selected.value.has(`data-list:${layer.id}`)) continue;
			for (const marker of layer.markers) {
				const key = getLocationId(marker.coordinates);
				const location = locations.get(key) ?? [];
				location.push(createDataListMarkerFeature(layer, marker));
				locations.set(key, location);
			}
		}
		const dataListMarkers = [...locations].map(([id, location]): DataListMarkerFeature => {
			// prefer the label of a plain place, it is the more specific one
			const first = location.find((marker) => !marker.properties.targetType) ?? location[0]!;
			const linkedMarkers = [
				...new Map(
					location.map((marker) => [
						JSON.stringify([marker.properties.targetType, marker.properties.textId]),
						marker,
					]),
				).values(),
			];
			const label = first.properties.name;
			return {
				type: "Feature",
				id,
				geometry: first.geometry,
				properties: {
					alt: label,
					dataListMapColors: location.flatMap(
						(marker) => marker.properties.dataListMapColors ?? [],
					),
					dataListMapMarkers: linkedMarkers,
					hitCount: linkedMarkers.filter((marker) => marker.properties.targetType).length,
					label,
					name: label,
					params: first.properties.params,
					targetType: first.properties.targetType,
					textId: first.properties.textId,
					type: "geo",
				},
			};
		});
		return dataListMarkers as unknown as Array<Feature<Point, MarkerProperties>>;
	}
	return queries.value.flatMap((query) => query.data ?? []);
});

const hasSpatialData = computed(() =>
	markers.value.some((marker) => {
		const coordinates = marker.geometry?.coordinates;
		return (
			Array.isArray(coordinates) &&
			coordinates.length >= 2 &&
			typeof coordinates[0] === "number" &&
			typeof coordinates[1] === "number" &&
			Number.isFinite(coordinates[0]) &&
			Number.isFinite(coordinates[1])
		);
	}),
);
</script>

<template>
	<div class="relative isolate grid size-full grid-rows-[auto_1fr]">
		<GeoMapToolbar
			v-if="itemsById.size > 0"
			:options="itemsById"
			:selected="selected"
			@select="onSelect"
			@toggle-list="(id) => toggleList(id.slice('data-list:'.length))"
		/>

		<VisualisationContainer
			v-slot="{ width, height }"
			:class="{ 'opacity-50 grayscale': isLoading }"
		>
			<GeoMap
				v-if="hasSpatialData"
				:height="height"
				:highlighted-id="highlightedLocationId"
				:markers="markers"
				:width="width"
				@clear-highlight="emit('update:params', { ...params, queryString: '' })"
				@marker-click="onMarkerClick"
			/>

			<Centered v-if="isLoading">
				<LoadingIndicator />
			</Centered>
			<Centered v-else-if="!hasSpatialData && !isDataListMap"> No spatial data to render </Centered>
		</VisualisationContainer>

		<p
			v-if="isDataListMap && !isLoading && !hasSpatialData"
			class="pointer-events-none absolute inset-0 z-10 grid place-items-center"
		>
			No spatial data to render
		</p>
	</div>
</template>
