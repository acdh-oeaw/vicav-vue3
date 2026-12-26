<script lang="ts" setup>
import { debounce } from "@acdh-oeaw/lib";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import type { Feature, Point } from "geojson";
import {
	circleMarker,
	divIcon,
	geoJSON,
	latLng,
	type Layer,
	type Map as LeafletMap,
	map as createMap,
	type Marker as LeafletMarker,
	Marker,
	marker,
	type Point as LeafletPoint,
} from "leaflet";
import maplibregl from "maplibre-gl";

import mapStyle from "@/assets/mapStyles.json";
import { type GeoMapContext, key, type MarkerProperties } from "@/components/geo-map.context.ts";
import GeoMapPopupContent from "@/components/geo-map-popup-content.vue";
import type { MarkerType } from "@/types/global.ts";

const { markerSettings } = useMarkerStore();
const { getDataListMarkerSVG, getPetalMarker } = usePetalMarker();

interface Props {
	height: number;
	markers: Array<Feature<Point, MarkerProperties>>;
	width: number;
	markerType?: MarkerType;
	selection?: [number, number];
	/** Id of the feature that should stand out from the other markers. */
	highlightedId?: string;
	useCustomClickHandler?: boolean;
	showSingleMarkerPopup?: boolean;
	/** List active feature values (with links) per location instead of just the locations. */
	showActiveFeaturesPopup?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
	(event: "ready", map: LeafletMap): void;
	(event: "marker-click", feature: Feature<Point, MarkerProperties>): void;
	(event: "clear-highlight"): void;
}>();

const { data: config } = useGeoMapConfig();

interface ComponentPopupInfo {
	id: string;
	props: {
		markers: Array<Feature<Point, MarkerProperties>>;
		groupMarkers: boolean;
	};
}

type DataListMapMarkerProperties = MarkerProperties & {
	dataListMapColors?: Array<string>;
	dataListMapMarkers?: Array<Feature<Point, MarkerProperties>>;
};

const componentPopups = ref<Array<ComponentPopupInfo>>([]);
const openedPopupId = ref<number | null>(null);
const mapRef = ref<HTMLElement | null>(null);
const popupRef = ref<ComponentPublicInstance | null>(null);
const currentPopup = computed(() =>
	componentPopups.value.find((popup) => popup.id === openedPopupId.value?.toString()),
);

/*watchEffect(() => {
	componentPopups.value.forEach((popup) => {
		const element = popupElements.value.get(popup.id);
		const leafletMarker = context.featureGroups.markers?.getLayer(parseInt(popup.id));
		if (leafletMarker == null || element == null) return;
		leafletMarker.bindPopup(element.$el, { minWidth: 150 });
	});
});*/

const context: GeoMapContext = {
	map: null,
	baseLayer: null,
	featureGroups: {
		markers: null,
	},
};

function ensureRtlTextPlugin() {
	const status =
		typeof maplibregl.getRTLTextPluginStatus === "function"
			? maplibregl.getRTLTextPluginStatus()
			: null;
	if (status === "unavailable") {
		maplibregl.setRTLTextPlugin(
			"https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js",
			true, // Lazy load the plugin
		);
	}
}

const ptDistanceSq = function (pt1: LeafletPoint, pt2: LeafletPoint): number {
	const dx = pt1.x - pt2.x;
	const dy = pt1.y - pt2.y;
	return dx * dx + dy * dy;
};

function getGridCell(lat: number, long: number) {
	// Divides the map into a grid based on the current zoom level.
	// The grid size is 45 degrees at zoom level 1 and halves with each zoom level.
	// To reduce the number of computations per marker, reduce the base size (currently 45).
	const gridSize = 45 / Math.pow(2, context.map?.getZoom() ?? 1);
	return {
		long: Math.floor(long / gridSize),
		lat: Math.floor(lat / gridSize),
	};
}

function updateDynamicGrid() {
	const markerGrid: Record<number, Record<number, Array<Feature<Point, MarkerProperties>>>> = {};
	const markers = Object.values(props.markers);

	markers.forEach((marker) => {
		if (!marker.geometry?.coordinates || marker.geometry.coordinates.length < 2) {
			return;
		}
		const cell = getGridCell(marker.geometry.coordinates[1]!, marker.geometry.coordinates[0]!);
		if (!markerGrid[cell.lat]) {
			markerGrid[cell.lat] = {};
		}
		if (!markerGrid[cell.lat]![cell.long]) {
			markerGrid[cell.lat]![cell.long] = [];
		}
		markerGrid[cell.lat]![cell.long]!.push(marker);
	});

	dynamicMarkerGrid.value = markerGrid;
}

const dynamicMarkerGrid = ref<
	Record<number, Record<number, Array<Feature<Point, MarkerProperties>>>>
>({});

function getNearbyMarkersBasedOnDynamicGrid(
	marker: LeafletMarker,
	distance: number,
): Array<Feature> {
	if (context.map === null) return [];
	const { lat, long } = getGridCell(
		marker.feature?.geometry.coordinates[1] ?? 0,
		marker.feature?.geometry.coordinates[0] ?? 0,
	);
	const nearbyMarkers: Array<Feature> = [];
	const pxSq = distance * distance;
	const markerPt = context.map.latLngToLayerPoint(marker.getLatLng());

	for (let i = lat - 1; i <= lat + 1; i++) {
		for (let j = long - 1; j <= long + 1; j++) {
			if (dynamicMarkerGrid.value[i] && dynamicMarkerGrid.value[i]![j]) {
				dynamicMarkerGrid.value[i]![j]?.forEach((m) => {
					const mPt = context.map!.latLngToLayerPoint(
						latLng(m.geometry.coordinates[1]!, m.geometry.coordinates[0]!),
					);
					if (ptDistanceSq(mPt, markerPt) < pxSq) {
						nearbyMarkers.push(m);
					}
				});
			} else {
				if (lat === i && long === j)
					console.warn(
						"No grid entry found for marker",
						marker,
						{ lat, long },
						dynamicMarkerGrid.value[i],
					);
			}
		}
	}
	return nearbyMarkers;
}

// Bind a popup listing nearby data to markers close to each other.
// Remove existing if there are no nearby markers on the map anymore.
const addNearbyDataPopup = function (marker: LeafletMarker) {
	const featureGroup = context.featureGroups.markers;
	const map = context.map;
	const dataListMapMarkers = (marker.feature!.properties as DataListMapMarkerProperties)
		.dataListMapMarkers;
	if (
		featureGroup === null ||
		map === null ||
		marker.feature!.properties!.targetType === null ||
		marker.feature!.properties!.targetType === "" ||
		marker.feature!.properties!.targetId
	)
		return;

	const distance = Math.floor(2 * map.getZoom());
	const id = featureGroup.getLayerId(marker);
	const nearbyMarkerData =
		dataListMapMarkers ?? getNearbyMarkersBasedOnDynamicGrid(marker, distance);

	if (dataListMapMarkers || nearbyMarkerData.length > 1 || props.showSingleMarkerPopup) {
		const markers = nearbyMarkerData.sort((a, b) => {
			return a.properties!.label?.localeCompare(b.properties!.label);
		});

		// @todo determine whether grouping is needed based on the number of
		// feature groups once separate feature groups for queries are supported.
		const contentTypes: Array<string> = [];
		markers.forEach((marker) => {
			if (!contentTypes.includes(marker.properties!.targetType)) {
				contentTypes.push(marker.properties!.targetType);
			}
		});

		componentPopups.value.push({
			id: id.toString(),
			props: {
				markers: markers as Array<Feature<Point, MarkerProperties>>,
				groupMarkers: dataListMapMarkers != null || contentTypes.length > 1,
			},
		});
	}
};

function updateMarkers(updateViewport = true) {
	const featureGroup = context.featureGroups.markers;

	if (featureGroup == null) return;

	featureGroup.clearLayers();

	props.markers.forEach((marker) => {
		if (marker.geometry.coordinates.length > 0) featureGroup.addData(marker);
	});

	featureGroup.eachLayer((layer) => {
		layer.on("mouseover", () => {
			showHoverTooltip(layer);
		});
		layer.on("mouseout", () => {
			syncLayerTooltip(layer);
		});
	});

	updateHighlight();
	updateTooltips();

	if (updateViewport) fitAllMarkersOnViewport();
	updatePopups();
}

function updatePopups() {
	if (config.nearbyMarkersPopup && context.featureGroups.markers) {
		const featureGroup = context.featureGroups.markers;
		updateDynamicGrid();
		componentPopups.value = [];
		Object.values(featureGroup.getLayers()).forEach((marker) => {
			addNearbyDataPopup(marker as LeafletMarker);
		});
	}
}

function fitAllMarkersOnViewport() {
	if (context.featureGroups.markers !== null) {
		const boundingBox = context.featureGroups.markers.getBounds();
		if (typeof boundingBox === "object" && Object.keys(boundingBox).length > 0) {
			// A single location has no extent, so without a limit it would be shown at street level.
			const isSingleLocation = boundingBox.getNorthEast().equals(boundingBox.getSouthWest());
			context.map?.fitBounds(boundingBox, {
				animate: false,
				...(isSingleLocation ? { maxZoom: 10 } : {}),
			});
		}
	}
}

function getTooltipContent(feature: Feature<Point, MarkerProperties>) {
	return `${feature.properties.name}${feature.properties.hitCount ? ` (${feature.properties.hitCount})` : ""}`;
}

function getLayerFeature(layer: Layer) {
	return "feature" in layer
		? (layer.feature as Feature<Point, MarkerProperties> | undefined)
		: undefined;
}

function isHighlighted(layer: Layer) {
	return Boolean(props.highlightedId) && getLayerFeature(layer)?.id === props.highlightedId;
}

let highlightedLayer: Layer | undefined;

/** Enlarges the highlighted marker, puts it on top, and fades all others. */
function updateHighlight() {
	const layers = context.featureGroups.markers?.getLayers() ?? [];
	const hasHighlight = layers.some(isHighlighted);
	layers.forEach((layer) => {
		if (!(layer instanceof Marker)) return;
		const highlighted = isHighlighted(layer);
		const colors = (getLayerFeature(layer)?.properties as DataListMapMarkerProperties | undefined)
			?.dataListMapColors;
		if (colors?.length && highlighted !== (layer === highlightedLayer))
			layer.setIcon(getDataListMarkerIcon(colors, highlighted));
		layer.setZIndexOffset(highlighted ? 10000 : 0);
		layer.setOpacity(hasHighlight && !highlighted ? 0.5 : 1);
	});
	highlightedLayer = layers.find(isHighlighted);
}

function clearHighlight() {
	if (props.highlightedId) emit("clear-highlight");
}

function panToHighlighted() {
	const layer = context.featureGroups.markers?.getLayers().find(isHighlighted);
	if (!(layer instanceof Marker) || context.map === null) return;
	if (!context.map.getBounds().contains(layer.getLatLng())) context.map.panTo(layer.getLatLng());
}

function syncLayerTooltip(layer: Layer) {
	layer.unbindTooltip();
	const feature = getLayerFeature(layer);
	if (feature == null || !isHighlighted(layer)) return;
	layer.bindTooltip(getTooltipContent(feature), {
		direction: "top",
		offset: [0, -20],
		permanent: true,
	});
}

function showHoverTooltip(layer: Layer) {
	const feature = getLayerFeature(layer);
	if (feature == null) return;

	layer.unbindTooltip();
	layer.bindTooltip(getTooltipContent(feature), {
		permanent: false,
		sticky: true,
	});
	layer.openTooltip();
}

function sanitizeColor(color: string): string {
	return /^#[\da-f]{6}$/i.test(color) ? color : "#64748b";
}

function getDataListMarkerIcon(colors: Array<string>, highlighted = false) {
	return divIcon({
		className: highlighted ? "custom-marker-icon geo-map-highlighted-marker" : "custom-marker-icon",
		html: getDataListMarkerSVG(colors.map(sanitizeColor)).outerHTML,
	});
}

function updateTooltips() {
	if (!context.map || !context.featureGroups.markers) return;
	context.featureGroups.markers.eachLayer((layer) => {
		syncLayerTooltip(layer);
	});
}

onMounted(async () => {
	if (mapRef.value == null) return;

	context.map = createMap(mapRef.value, config.options).setView(
		config.initialViewState.center ?? { lat: 0, lng: 0 },
		config.initialViewState.zoom,
	);

	ensureRtlTextPlugin();

	context.baseLayer = maplibreGL({
		//@ts-expect-error Type 'number' is not assignable to type '8'
		style: mapStyle,
		// Allow reading from the WebGL canvas for export.
		canvasContextAttributes: {
			preserveDrawingBuffer: true,
		},
	}).addTo(context.map);

	context.featureGroups.markers = geoJSON<MarkerProperties, Point>(undefined, {
		onEachFeature(feature, layer) {
			layer.on({
				async click() {
					clearHighlight();
					layer.unbindPopup();
					openedPopupId.value = null;
					const id = context.featureGroups.markers?.getLayerId(layer);
					openedPopupId.value = id ? id : null;
					await nextTick();
					if (config.nearbyMarkersPopup && popupRef.value !== null) {
						layer.bindPopup(popupRef.value!.$el, { minWidth: 150 }).openPopup();
					} else {
						emit("marker-click", feature);
					}
				},
			});
		},
		pointToLayer(feature, latlng) {
			const colors = (feature.properties as DataListMapMarkerProperties).dataListMapColors;
			if (colors?.length) {
				return marker(latlng, {
					icon: getDataListMarkerIcon(colors),
					riseOnHover: true,
				});
			}
			if (props.markerType === "petal") return getPetalMarker(feature, latlng);
			if (feature.properties.type === "reg") {
				return circleMarker(latlng, config.marker.region);
			}

			return marker(latlng, config.marker.place);
		},
	}).addTo(context.map);

	updateMarkers();
	// Marker clicks do not bubble to the map, they clear the highlight on their own.
	context.map.on("click", clearHighlight);
	context.map.on("zoomend", () => {
		updatePopups();
	});
	context.map.on("zoom", () => {
		updateTooltips();
	});
});

watch(
	() => props.markers,
	() => updateMarkers(),
);

watch(
	() => markerSettings.triggerRepaint,
	() => {
		if (markerSettings.triggerRepaint) {
			updateMarkers(false);
			markerSettings.triggerRepaint = false;
		}
	},
);

watch(
	() => props.highlightedId,
	(highlightedId) => {
		// The highlight may be cleared by a click on a marker, which opens a popup.
		if (highlightedId) context.map?.closePopup();
		updateHighlight();
		updateTooltips();
		panToHighlighted();
	},
);

const resize = debounce(() => {
	if (context.map === null) {
		return;
	}
	const previousBoundingBox = context.map.getBounds();
	void nextTick(() => {
		context.map?.invalidateSize();
		const featureMarkerBounds = context.featureGroups.markers?.getBounds();
		const isAllMarkersInView =
			featureMarkerBounds === undefined || Object.keys(featureMarkerBounds).length === 0
				? false
				: previousBoundingBox.contains(featureMarkerBounds);
		if (isAllMarkersInView) {
			fitAllMarkersOnViewport();
		} else {
			context.map?.fitBounds(previousBoundingBox, { animate: false });
		}
	});
}, 150);

watch(
	[
		() => {
			return props.width;
		},
		() => {
			return props.height;
		},
	],
	resize,
);

watch(
	() => props.selection,
	() => {
		if (props.selection) {
			context.map?.closePopup();
			context.map?.flyTo([props.selection[1], props.selection[0]], 10);
		}
	},
);

onUnmounted(() => {
	context.map?.remove();
});

provide(key, context);
</script>

<template>
	<div ref="mapRef" class="absolute inset-0 grid" data-geo-map />
	<slot :context="context" />
	<GeojsonMapPopupContent
		v-if="currentPopup && props.showActiveFeaturesPopup"
		:key="`features-${currentPopup.id}`"
		ref="popupRef"
		:markers="currentPopup.props.markers"
		@anchor-click="(feature) => emit('marker-click', feature)"
	/>
	<GeoMapPopupContent
		v-else-if="currentPopup"
		v-bind="currentPopup.props"
		:id="currentPopup.id"
		:key="currentPopup.id"
		ref="popupRef"
		:use-custom-click-handler="props.useCustomClickHandler"
		@anchor-click="(feature) => (props.useCustomClickHandler ? emit('marker-click', feature) : {})"
	/>
</template>

<style>
.leaflet-container {
	isolation: isolate;
}

.leaflet-container:focus {
	outline: none;
}

/* Leaflet positions the icon with an inline transform, so only its content can be scaled. */
.geo-map-highlighted-marker > div {
	filter: drop-shadow(0 0 1px rgb(0 0 0 / 80%));
	scale: 2.5;
}

/** Fix a11y issues. */
.leaflet-control-attribution a {
	color: inherit;
	text-decoration: underline;
	text-underline-offset: 0.1em;
}
</style>
