import { describe, expect, it } from "vitest";

import type { FeatureCollection } from "@/lib/api-client";

import { getGazetteerMarkers } from "./gazetteer-markers.ts";

function place(
	id: string,
	name: string,
	localName?: string,
): FeatureCollection["features"][number] {
	return {
		type: "Feature",
		id,
		geometry: { type: "Point", coordinates: [39.19972, 36.91278] },
		properties: {
			"@type": "geo",
			"@id": id,
			location: { geos: [] },
			prefLabel_placeName: { "@type": "prefLabel", $: name },
			...(localName
				? { local_placeName: { "@lang": "ar-Latn", "@type": "local", $: localName } }
				: {}),
		},
	};
}

const gazetteer: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		place("bazda", "Bazda", "Bazda"),
		place("bilgili", "Bilgili", "Abu Rǧūm"),
		place("urfa", "Urfa"),
		{ ...place("nowhere", "Nowhere"), geometry: null },
	],
};

describe("getGazetteerMarkers", () => {
	it("returns only the place with the given id", () => {
		const markers = getGazetteerMarkers(gazetteer, { placeId: "bazda" });
		expect(markers).toHaveLength(1);
		expect(markers[0]).toMatchObject({
			geometry: { coordinates: [39.19972, 36.91278] },
			properties: { type: "geo", label: "Bazda", name: "Bazda" },
		});
	});

	it("adds the local name only when it differs", () => {
		expect(getGazetteerMarkers(gazetteer, { placeId: "bilgili" })[0]?.properties.label).toBe(
			"Bilgili (Abu Rǧūm)",
		);
		expect(getGazetteerMarkers(gazetteer, { placeId: "urfa" })[0]?.properties.label).toBe("Urfa");
	});

	it.each(["baz", "unknown", "nowhere"])("returns no marker for %s", (id) => {
		expect(getGazetteerMarkers(gazetteer, { placeId: id })).toEqual([]);
	});

	it("returns all places a text refers to", () => {
		const reference = (source: string, id: string) => ({
			referencedBy: [{ source, ids: [{ reference: "geo:x", id }] }],
		});
		const features = [
			["a", "vicav_texts", "text1"],
			["b", "vicav_texts", "text1"],
			["c", "vicav_texts", "text2"],
			["d", "vicav_corpus", "text1"],
		].map(([id, source, textId]) => {
			const feature = place(id!, id!);
			return {
				...feature,
				properties: { ...feature.properties, ...reference(source!, textId!) },
			} as typeof feature;
		});
		const markers = getGazetteerMarkers(
			{ type: "FeatureCollection", features: [...features, place("e", "e")] },
			{ textId: "text1" },
		);
		expect(markers.map(({ id }) => id)).toEqual(["a", "b"]);
	});
});
