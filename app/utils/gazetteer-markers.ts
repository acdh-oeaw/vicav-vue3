import type { Feature, Point } from "geojson";

import type { FeatureCollection, GeoPlace, MarkerProperties } from "@/lib/api-client";

type GazetteerPlace = Pick<
	GeoPlace,
	"@id" | "@type" | "local_placeName" | "prefLabel_placeName" | "referencedBy"
>;

/** Project configs embed different geodata, the gazetteer can only be told by its description. */
export function isGazetteer(collection: FeatureCollection): boolean {
	const { properties } = collection;
	return (
		properties != null &&
		"description" in properties &&
		properties.description === "GEOJSON of the VICAV gazetteer"
	);
}

function getPlaceLabel(place: GazetteerPlace): string {
	const name = place.prefLabel_placeName.$ ?? place["@id"];
	const localName = place.local_placeName?.$;
	return localName && localName !== name ? `${name} (${localName})` : name;
}

function isReferencedByText(place: GazetteerPlace, textId: string): boolean {
	return (
		place.referencedBy?.some(
			({ source, ids }) => source === "vicav_texts" && ids.some(({ id }) => id === textId),
		) ?? false
	);
}

/** Converts a single gazetteer place, or all places a text refers to, to map markers. */
export function getGazetteerMarkers(
	gazetteer: FeatureCollection,
	query: { placeId: string } | { textId: string },
): Array<Feature<Point, MarkerProperties>> {
	return gazetteer.features.flatMap((feature: FeatureCollection["features"][number] | null) => {
		// features which fail validation are replaced by null when the project is prepared
		if (feature == null) return [];
		const { geometry, id, properties } = feature;
		if (geometry == null || properties == null) return [];
		if (!("prefLabel_placeName" in properties)) return [];
		const isMatch =
			"textId" in query ? isReferencedByText(properties, query.textId) : id === query.placeId;
		if (!isMatch) return [];

		const label = getPlaceLabel(properties);
		return [
			{
				type: "Feature" as const,
				id,
				geometry: { type: "Point" as const, coordinates: geometry.coordinates },
				properties: {
					type: properties["@type"] === "geo" ? ("geo" as const) : ("reg" as const),
					name: label,
					label,
					alt: label,
					hitCount: 0,
					textId: properties["@id"],
				},
			},
		];
	});
}
