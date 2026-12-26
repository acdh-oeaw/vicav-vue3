// @vitest-environment nuxt
import { mockComponent, mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { createPinia, getActivePinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

import GeoMapWindowContent from "@/components/geo-map-window-content.vue";

import { useDataListMapStore } from "./use-data-list-map-store.ts";

const fixtures = vi.hoisted(() => {
	const place = (id: string, name: string, longitude: number, textId: string) => ({
		type: "Feature",
		id,
		geometry: { type: "Point", coordinates: [longitude, 37] },
		properties: {
			"@type": "geo",
			"@id": id,
			location: { geos: [] },
			prefLabel_placeName: { "@type": "prefLabel", $: name },
			referencedBy: [{ source: "vicav_texts", ids: [{ id: textId, reference: `geo:${id}` }] }],
		},
	});
	const gazetteer = {
		type: "FeatureCollection",
		properties: { description: "GEOJSON of the VICAV gazetteer" },
		features: [
			null,
			place("bazda", "Bazda", 39, "text1"),
			place("bilgili", "Bilgili", 40, "text1"),
			place("other", "Other", 41, "text2"),
		],
	};
	return {
		gazetteer,
		project: { geo: [] as Array<unknown> },
		getGeojsonGazetteer: vi.fn(() => Promise.resolve({ data: gazetteer })),
	};
});

mockNuxtImport("useProjectInfo", () => () => ({
	data: { value: { projectConfig: { staticData: { geo: fixtures.project.geo } } } },
	suspense: () => Promise.resolve(),
}));
mockNuxtImport("useApiClient", () => () => ({
	vicav: { getGeojsonGazetteer: fixtures.getGeojsonGazetteer },
}));
mockNuxtImport("useMarkerClickHandler", () => () => vi.fn());
mockNuxtImport("useGeoMarkerLayers", () => () => ({ value: [] }));
mockComponent("GeoMap", () => ({
	name: "GeoMap",
	props: ["markers", "highlightedId"],
	emits: ["clear-highlight"],
	template: "<div />",
}));
mockComponent("VisualisationContainer", () => ({
	template: '<div><slot :width="800" :height="600" /></div>',
}));

const text = { textId: "text1", title: "Place names" };
const layerId = "places:text1";

describe("text places layers", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		fixtures.getGeojsonGazetteer.mockClear();
		fixtures.project.geo = [{ type: "FeatureCollection", features: [] }, fixtures.gazetteer];
	});

	it("uses the embedded gazetteer without a request", () => {
		const store = useDataListMapStore();
		store.showTextPlaces(text);
		expect(store.layers[layerId]?.markers.map(({ id }) => id)).toEqual(["bazda", "bilgili"]);
		expect(fixtures.getGeojsonGazetteer).not.toHaveBeenCalled();
	});

	it("requests the gazetteer once if the project embeds other geodata", async () => {
		fixtures.project.geo = [{ type: "FeatureCollection", features: [] }];
		const store = useDataListMapStore();
		store.showTextPlaces(text);
		await store.loadGazetteer();
		await store.loadGazetteer();
		expect(store.layers[layerId]?.markers).toHaveLength(2);
		expect(fixtures.getGeojsonGazetteer).toHaveBeenCalledTimes(1);
	});

	it("toggles the layer, shows it again on request and does not duplicate it", () => {
		const store = useDataListMapStore();
		store.showTextPlaces(text);
		store.toggleLayer(layerId);
		expect(store.layers[layerId]?.enabled).toBe(false);
		store.showTextPlaces(text);
		expect(store.layers[layerId]?.enabled).toBe(true);
		expect(store.mergeMapLayers([store.layers[layerId]!])).toHaveLength(1);
		expect(store.textPlacesReferences).toEqual([text]);
	});

	it("highlights a place without replacing the markers", async () => {
		useDataListMapStore().showTextPlaces(text);
		const params = { endpoint: "data_markers", queryString: "" };
		const wrapper = await mountSuspended(GeoMapWindowContent, {
			props: { params },
			global: { plugins: [getActivePinia()!] },
		});
		const map = wrapper.findComponent({ name: "GeoMap" });
		const markers: unknown = map.props("markers");
		expect(markers).toHaveLength(2);
		expect(map.props("highlightedId")).toBeUndefined();
		await wrapper.setProps({ params: { ...params, queryString: "bilgili" } });
		await nextTick();
		expect(map.props("highlightedId")).toBe("40,37");
		expect(map.props("markers")).toBe(markers);

		(map.vm as unknown as { $emit: (event: string) => void }).$emit("clear-highlight");
		expect(wrapper.emitted("update:params")).toEqual([[params]]);
		wrapper.unmount();
	});
});
