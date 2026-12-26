import type { ReadonlyDeep } from "type-fest";
import { toRaw } from "vue";
import * as z from "zod";

import { useOpenapiSchema } from "@/composables/use-openapi-schema.ts";
import dataTypes from "@/config/dataTypes.ts";
import {
	type Author,
	type AuthorRef,
	BiblStructType,
	type GeoPlace,
	type Person,
	type RespStmt,
	type Taxonomy,
	type TEI,
	type TeiCorpus,
	type TeiHeader,
	Unit,
} from "@/lib/api-client";
import { type DataTypesEnum, GeoFeatureSchema } from "@/types/global.ts";
import type {
	ProjectResponse,
	ReadonlyProjectResponse,
	ValidationDiagnostic,
} from "@/types/project.ts";
import { type simpleTEIMetadata, SimpleTEIMetadataSchema } from "@/types/teiCorpus.ts";

export const TeiCorpusSchema = z.fromJSONSchema(
	useOpenapiSchema("TeiCorpus"),
) as z.ZodType<TeiCorpus>;
export const GeoPlaceSchema = z.fromJSONSchema(useOpenapiSchema("GeoPlace")) as z.ZodType<GeoPlace>;

interface ObjectWithID {
	"@id": string;
}

type PublicationMetadata = simpleTEIMetadata["publication"];
type PlaceMetadata = simpleTEIMetadata["place"];
interface GeoPlaceSource {
	text: { body: { listPlace: Array<GeoPlace> } };
}
export type GroupedSimpleItemsByDataType = Partial<Record<DataTypesEnum, Array<simpleTEIMetadata>>>;
export type GroupedSimpleItemsByPlace = Record<string, GroupedSimpleItemsByDataType>;
export type GroupedSimpleItemsByRegion = Record<string, GroupedSimpleItemsByPlace>;
export type GroupedSimpleItemsByCountry = Record<string, GroupedSimpleItemsByRegion>;
export type SimpleMetadataAccessorKey =
	| "id"
	| "label"
	| "title"
	| "dataType"
	| "category"
	| "recordingDate"
	| "resp"
	| "duration"
	| "audioAvailability"
	| "@hasTEIw"
	| "country"
	| "region"
	| "settlement";

export interface SimpleMetadataAccessor {
	key: SimpleMetadataAccessorKey;
	label: string;
	getValue: (item: simpleTEIMetadata) => string;
	filterable?: boolean;
	groupable?: boolean;
	sortable?: boolean;
}

export interface GroupSimpleItemsOptions {
	dataTypes: Array<DataTypesEnum>;
	filterListBy?: { key: SimpleMetadataAccessorKey; value: string };
	sort?: (a: simpleTEIMetadata, b: simpleTEIMetadata) => number;
}

const labelCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const simpleMetadataAccessors = {
	id: {
		key: "id",
		label: "ID",
		getValue: (item) => item.id,
		filterable: false,
		sortable: true,
	},
	label: {
		key: "label",
		label: "Title",
		getValue: (item) => item.label,
		filterable: true,
		sortable: true,
	},
	title: {
		key: "title",
		label: "Title",
		getValue: (item) => item.title,
		filterable: true,
		sortable: true,
	},
	dataType: {
		key: "dataType",
		label: "Data type",
		getValue: (item) => item.dataType,
		filterable: true,
		sortable: true,
	},
	category: {
		key: "category",
		label: "Category",
		getValue: (item) => item.category,
		filterable: true,
		sortable: true,
	},
	recordingDate: {
		key: "recordingDate",
		label: "Recording date",
		getValue: (item) => {
			if (typeof item.recordingDate === "string") return item.recordingDate;
			return item.recordingDate?.["@when"] ?? item.recordingDate?.$ ?? "";
		},
		filterable: false,
		sortable: true,
	},
	resp: {
		key: "resp",
		label: "Interviewer",
		getValue: (item) => item.resp,
		filterable: true,
		sortable: true,
	},
	duration: {
		key: "duration",
		label: "Duration",
		getValue: (item) => item.duration ?? "",
		filterable: false,
		sortable: true,
	},
	audioAvailability: {
		key: "audioAvailability",
		label: "Audio available",
		getValue: (item) => item.audioAvailability,
		filterable: true,
		sortable: true,
	},
	"@hasTEIw": {
		key: "@hasTEIw",
		label: "Transcription available",
		getValue: (item) => item["@hasTEIw"],
		filterable: true,
		sortable: true,
	},
	country: {
		key: "country",
		label: "Country",
		getValue: (item) => item.place.country ?? "",
		filterable: true,
		groupable: true,
		sortable: true,
	},
	region: {
		key: "region",
		label: "Region",
		getValue: (item) => item.place.region ?? "",
		filterable: true,
		groupable: true,
		sortable: true,
	},
	settlement: {
		key: "settlement",
		label: "Place",
		getValue: (item) => item.place.settlement ?? "",
		filterable: true,
		groupable: true,
		sortable: true,
	},
} as const satisfies Record<SimpleMetadataAccessorKey, SimpleMetadataAccessor>;

function hasIDAttribute(item: unknown): item is ObjectWithID {
	return Object.prototype.hasOwnProperty.call(item, "@id");
}

function isTeiCorpus(item: unknown): item is TeiCorpus {
	return Object.prototype.hasOwnProperty.call(item, "TEIs");
}

function isAuthorRef(item: unknown): item is AuthorRef {
	return (
		typeof item === "object" && item !== null && "@ref" in item && typeof item["@ref"] === "string"
	);
}

interface MetadataIndexes {
	responsibilitiesByReference: Map<string, Author | AuthorRef>;
	personsById: Map<string, Person>;
}

function buildMetadataIndexes(corpusMetadata: TeiHeader | undefined): MetadataIndexes {
	const responsibilitiesByReference = new Map<string, Author | AuthorRef>();
	for (const { persName } of corpusMetadata?.fileDesc.titleStmt.respStmts ?? []) {
		if (!persName) continue;
		const reference = isAuthorRef(persName)
			? persName["@ref"].startsWith("#")
				? persName["@ref"]
				: undefined
			: persName["@id"]
				? `#${persName["@id"]}`
				: undefined;
		if (reference && !responsibilitiesByReference.has(reference)) {
			responsibilitiesByReference.set(reference, persName);
		}
	}
	const personsById = new Map<string, Person>();
	for (const person of extractPersonList(corpusMetadata)) {
		const id = person["@id"];
		if (id && !personsById.has(id)) personsById.set(id, person);
	}
	return { responsibilitiesByReference, personsById };
}

function logInvalidCorpusItem(item: unknown, itemIndex: number, error: z.ZodError): void {
	if (hasIDAttribute(item)) {
		console.error(`Error parsing item ${itemIndex.toString()} with @id: ${item["@id"]}`);
	} else {
		console.error("Error parsing item without @id attribute");
	}

	console.error(error);
}

function parseRawItems(
	table: Array<unknown>,
	diagnostics: Array<ValidationDiagnostic>,
): Array<TeiCorpus> {
	return table.flatMap((item, itemIndex) => {
		if (!item || typeof item !== "object" || !isTeiCorpus(item)) return [];
		// TeiCorpusSchema recursively validates all TEIs; do not parse them a second time.
		const parsedCorpus = TeiCorpusSchema.safeParse(toRaw(item));
		if (parsedCorpus.success) return [parsedCorpus.data];
		logInvalidCorpusItem(item, itemIndex, parsedCorpus.error);
		diagnostics.push(diagnostic("corpus", item, itemIndex, parsedCorpus.error));
		return [];
	});
}

function getRecordProperty(value: unknown, key: string): unknown {
	if (!value || typeof value !== "object") return undefined;

	return (value as Record<string, unknown>)[key];
}

function parseGeoItems(
	table: Array<unknown>,
	diagnostics: Array<ValidationDiagnostic>,
): Array<GeoPlaceSource> {
	return table.flatMap((item, itemIndex) => {
		const itemRecord = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
		const candidates = [item, itemRecord.Geo, itemRecord.TEI].filter(Boolean);

		for (const candidate of candidates) {
			const text = getRecordProperty(candidate, "text");
			const body = getRecordProperty(text, "body");
			const listPlace = getRecordProperty(body, "listPlace");

			if (!Array.isArray(listPlace)) continue;

			const places = listPlace.flatMap((place, placeIndex) => {
				const parsedPlace = GeoPlaceSchema.safeParse(place);

				if (!parsedPlace.success)
					diagnostics.push(
						diagnostic(
							"geographic-place",
							place,
							`${String(itemIndex)}:${String(placeIndex)}`,
							parsedPlace.error,
						),
					);
				return parsedPlace.success ? [parsedPlace.data] : [];
			});

			if (places.length > 0) return [{ text: { body: { listPlace: places } } }];
		}

		return [];
	});
}

function resolveDataType(dataTypeCollection: string): string {
	const matchedDataType = Object.values(dataTypes).find(
		(dataTypeObject) => dataTypeObject.collection === dataTypeCollection,
	);

	return matchedDataType ? matchedDataType.targetType : "Text";
}

function parseDurationInSeconds(item: TEI): number | undefined {
	const durationIso = item.teiHeader?.fileDesc.sourceDesc.recordingStmt?.recording["@dur-iso"];

	if (!durationIso) return undefined;

	return Number.parseInt(durationIso.replace("PT", "").replace(".0", ""), 10);
}

function formatDuration(durationInSeconds: number | undefined): string | undefined {
	if (!durationInSeconds) return undefined;

	const hours = Math.floor(durationInSeconds / 3600);
	const seconds = Math.floor(durationInSeconds % 60);
	const minutes = Math.floor((durationInSeconds % 3600) / 60);

	return `${hours ? `${String(hours).padStart(2, "0")}:` : ""}${String(minutes).padStart(
		2,
		"0",
	)}:${String(seconds).padStart(2, "0")}`;
}

function resolveAuthorDisplayName(author: Author | AuthorRef | undefined): string | undefined {
	if (author?.forename && author.surname) {
		return `${author.forename.$} ${author.surname.$}`;
	}
	return author && "name" in author ? author.name?.$ : undefined;
}

function resolveRecordingResponsibilityName(item: TEI, indexes: MetadataIndexes): string {
	const recording = item.teiHeader?.fileDesc.sourceDesc.recordingStmt?.recording;
	const persName = recording?.respStmt?.persName;
	const { given, family } = resolveResponsiblePeople(recording?.respStmt, indexes);
	return (
		[given, family].filter(Boolean).join(" ") ||
		(isAuthorRef(persName) ? persName["@ref"].replace(/^corpus:/, "") : "")
	);
}

function resolvePlaceSettlement(item: TEI): string | undefined {
	const place = item.teiHeader?.profileDesc?.settingDesc?.place;

	if (place?.placeName?.$) return place.placeName.$;

	const firstSettlementName = place?.settlement?.name.at(0);
	if (firstSettlementName?.$) return firstSettlementName.$;

	return place?.settlement?.name.find((name) => name["@lang"] === "en")?.$;
}

function normalizeGeoReference(reference: string): string {
	return reference
		.trim()
		.replace(/^geo:/i, "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[\s_-]+/g, "")
		.toLowerCase();
}

function resolveGeoPlaceName(place: GeoPlace): string | undefined {
	return place.prefLabel_placeName.$ ?? place.standard_placeName?.$ ?? place.local_placeName?.$;
}

function buildGeoPlaceMetadata(place: GeoPlace): PlaceMetadata {
	const placeName = resolveGeoPlaceName(place);
	const hierarchyKey = place["@type"] === "reg" ? "region" : "settlement";

	return {
		[hierarchyKey]: placeName,
		country: place.location.country?.$,
	};
}

function buildGeoPlaceIndex(geoItems: Array<GeoPlaceSource> = []): Map<string, PlaceMetadata> {
	const geoPlaceIndex = new Map<string, PlaceMetadata>();

	for (const geoItem of geoItems) {
		for (const place of geoItem.text.body.listPlace) {
			const placeMetadata = buildGeoPlaceMetadata(place);
			const references = [
				place["@id"],
				resolveGeoPlaceName(place),
				place.standard_placeName?.$,
				place.local_placeName?.$,
				place.geoNames_idno?.$,
			].filter((reference): reference is string => Boolean(reference));

			for (const reference of references) {
				geoPlaceIndex.set(normalizeGeoReference(reference), placeMetadata);
			}
		}
	}

	return geoPlaceIndex;
}

function resolveGeoPlaceMetadata(
	item: TEI,
	geoPlaceIndex: Map<string, PlaceMetadata>,
): PlaceMetadata {
	const directPlaceReference = item.teiHeader?.profileDesc?.settingDesc?.place?.["@sameAs"];
	const settingPlaceReference =
		item.teiHeader?.profileDesc?.settingDesc?.setting?.placeName?.["@sameAs"];
	const languagePlaceReference =
		item.teiHeader?.profileDesc?.langUsage?.language?.settingDesc?.listPlace?.place?.["@sameAs"];
	const references = [directPlaceReference, settingPlaceReference, languagePlaceReference].filter(
		(reference): reference is string => Boolean(reference),
	);

	for (const reference of references) {
		const placeMetadata = geoPlaceIndex.get(normalizeGeoReference(reference));
		if (placeMetadata) return placeMetadata;
	}

	return {};
}

function resolvePlaceMetadata(
	item: TEI,
	placeSettlement: string | undefined,
	geoPlaceIndex: Map<string, PlaceMetadata>,
): PlaceMetadata {
	const teiPlace = item.teiHeader?.profileDesc?.settingDesc?.place;
	const geoPlace = resolveGeoPlaceMetadata(item, geoPlaceIndex);

	return {
		settlement: placeSettlement ?? geoPlace.settlement,
		country: teiPlace?.country?.$ ?? geoPlace.country,
		region: teiPlace?.region?.$ ?? geoPlace.region,
	};
}

function buildSimplePerson(person: Person) {
	return {
		name: person["@id"] ?? "",
		sex: person["@sex"] ?? person.sex?.$ ?? "n/a",
		age: person["@age"] ?? "n/a",
		dob: person.birth?.$ ?? person.birth?.date?.$ ?? "n/a",
	};
}

function extractPersons(
	item: TEI,
	indexes: MetadataIndexes,
): Array<simpleTEIMetadata["person"][number]> {
	const teiPersons = item.teiHeader?.profileDesc?.particDesc?.listPerson;

	if (!teiPersons) return [];

	return teiPersons.flatMap((person) => {
		const personId = (person["@sameAs"] ?? person.$ ?? "").replace("corpus:", "");
		const matchingPerson = indexes.personsById.get(personId);
		const rawAge = person["@age"]?.trim();
		const participantAge = rawAge === "" ? undefined : rawAge;

		return matchingPerson
			? [
					{
						...buildSimplePerson(matchingPerson),
						age: participantAge ?? matchingPerson["@age"] ?? "n/a",
					},
				]
			: [];
	});
}

function extractPersonList(corpusMetadata: TeiHeader | undefined): Array<Person> {
	return corpusMetadata?.profileDesc?.particDesc?.listPerson ?? [];
}

function resolveResponsiblePeople(
	itemRespStmt: RespStmt | undefined,
	indexes: MetadataIndexes,
): { given: string; family: string } {
	const persName = itemRespStmt?.persName;
	const reference = isAuthorRef(persName) ? persName["@ref"] : "";
	const contributor = reference.startsWith("corpus:")
		? indexes.responsibilitiesByReference.get(reference.replace(/^corpus:/, "#"))
		: undefined;
	const author = contributor ?? persName;
	if (author?.forename && author.surname) {
		return { given: author.forename.$, family: author.surname.$ };
	}
	if (persName?.forename && persName.surname) {
		return { given: persName.forename.$, family: persName.surname.$ };
	}
	const inlineName =
		persName && "$" in persName && typeof persName.$ === "string" ? persName.$.trim() : "";
	return {
		given: resolveAuthorDisplayName(author) ?? resolveAuthorDisplayName(persName) ?? inlineName,
		family: "",
	};
}

function buildResponsibilityData(item: TEI, indexes: MetadataIndexes) {
	const peopleByRole = new Map<string, Array<ReturnType<typeof resolveResponsiblePeople>>>();
	for (const statement of item.teiHeader?.fileDesc.titleStmt.respStmts ?? []) {
		const role = statement.resp.$?.trim();
		if (!role) continue;

		const people = peopleByRole.get(role) ?? [];
		people.push(resolveResponsiblePeople(statement, indexes));
		peopleByRole.set(role, people);
	}
	return peopleByRole;
}

function createEmptyPublication(): PublicationMetadata {
	return {
		refType: "external",
		type: "",
		bibl: {
			author: [],
			title: "",
			issued: [],
		},
	};
}

function resolveBiblScopeValue(item: TEI, unit: Unit): string | undefined {
	return item.teiHeader?.fileDesc.sourceDesc.biblStruct?.monogr?.imprint.biblScopes?.find(
		(scope) => scope["@unit"] === unit,
	)?.$;
}

function buildBookSectionPublication(item: TEI): PublicationMetadata {
	const biblStruct = item.teiHeader!.fileDesc.sourceDesc.biblStruct!;

	return {
		refType: "external",
		type: "chapter",
		bibl: {
			"container-title": biblStruct.monogr?.title?.$,
			title: biblStruct.analytic?.title?.$ ?? "",
			author: [
				{
					given: biblStruct.analytic?.author?.forename?.$ ?? "",
					family: biblStruct.analytic?.author?.surname?.$ ?? "",
				},
			],
			editor: [
				{
					given: biblStruct.monogr?.editor?.forename?.$ ?? "",
					family: biblStruct.monogr?.editor?.surname?.$ ?? "",
				},
			],
			issued: [biblStruct.monogr?.imprint.date.$ ?? ""],
			publisherPlace: biblStruct.monogr?.imprint.pubPlace?.$,
			page: resolveBiblScopeValue(item, Unit.Page),
		},
	};
}

function buildJournalArticlePublication(item: TEI): PublicationMetadata {
	const biblStruct = item.teiHeader!.fileDesc.sourceDesc.biblStruct!;

	return {
		refType: "external",
		type: "journalArticle",
		bibl: {
			"container-title": biblStruct.monogr?.title?.$,
			title: biblStruct.analytic?.title?.$ ?? "",
			author: [
				{
					given: biblStruct.analytic?.author?.forename?.$ ?? "",
					family: biblStruct.analytic?.author?.surname?.$ ?? "",
				},
			],
			editor: [
				{
					given: biblStruct.monogr?.editor?.forename?.$ ?? "",
					family: biblStruct.monogr?.editor?.surname?.$ ?? "",
				},
			],
			issued: [biblStruct.monogr?.imprint.date.$ ?? ""],
			publisherPlace: biblStruct.monogr?.imprint.pubPlace?.$,
			volume: resolveBiblScopeValue(item, Unit.Volume),
			page: resolveBiblScopeValue(item, Unit.Page),
		},
	};
}

function buildThesisPublication(item: TEI): PublicationMetadata {
	const biblStruct = item.teiHeader!.fileDesc.sourceDesc.biblStruct!;

	return {
		refType: "external",
		type: "book",
		bibl: {
			title: biblStruct.monogr?.title?.$ ?? "",
			author: [
				{
					given: biblStruct.monogr?.author?.forename?.$ ?? "",
					family: biblStruct.monogr?.author?.surname?.$ ?? "",
				},
			],
			issued: [biblStruct.monogr?.imprint.date.$ ?? ""],
			publisherPlace: biblStruct.monogr?.imprint.pubPlace?.$,
		},
	};
}

function buildPublication(item: TEI): PublicationMetadata {
	const biblType = item.teiHeader?.fileDesc.sourceDesc.biblStruct?.["@type"];

	if (biblType === BiblStructType.BookSection) return buildBookSectionPublication(item);
	if (biblType === BiblStructType.JournalArticle) return buildJournalArticlePublication(item);
	if (biblType === BiblStructType.Thesis) return buildThesisPublication(item);

	return createEmptyPublication();
}

function mergeCorpusTaxonomies(corpusMetadata: TeiHeader | undefined): Taxonomy {
	return (
		corpusMetadata?.encodingDesc?.classDecl?.taxonomies.reduce<Taxonomy>(
			(mergedTaxonomy, taxonomy) => {
				return {
					categories: mergedTaxonomy.categories.concat(taxonomy.categories),
				};
			},
			{ categories: [] },
		) ?? { categories: [] }
	);
}

function resolveCategory(
	item: TEI,
	resolvedDataType: string,
	corpusMetadata: TeiHeader | undefined,
): string {
	if (resolvedDataType !== "CorpusText" || !corpusMetadata) return "";
	if (!item.teiHeader) return "Unknown";

	const firstCategoryReference = item.teiHeader.profileDesc?.textClass?.catRefs.at(0);
	const categoryTarget = firstCategoryReference ? firstCategoryReference["@target"] : undefined;
	const categoryId = categoryTarget ? categoryTarget.replace("corpus:", "") : undefined;
	const matchingCategory = mergeCorpusTaxonomies(corpusMetadata).categories.find(
		(category) => category["@id"] === categoryId,
	);

	if (matchingCategory?.catDesc.name?.$) return matchingCategory.catDesc.name.$;
	if (matchingCategory?.catDesc.$) return matchingCategory.catDesc.$;

	return "Unknown";
}

function resolveLabel(
	item: TEI,
	resolvedDataType: string,
	persons: Array<simpleTEIMetadata["person"][number]>,
	placeSettlement: string | undefined,
): string {
	const teiHeader = item.teiHeader;
	const title = teiHeader?.fileDesc.titleStmt.titles?.at(0)?.$;

	if (resolvedDataType === "CorpusText" && title) return title;
	if (persons.at(0)) return persons[0]!.name;
	if (title) return title;
	if (!persons.at(0)?.name) {
		return item["@id"] ?? teiHeader?.fileDesc.publicationStmt.idno?.$ ?? "no_id";
	}

	return placeSettlement ?? "";
}

function resolveTitle(
	item: TEI,
	label: string,
	persons: Array<simpleTEIMetadata["person"][number]>,
): string {
	const title = item.teiHeader?.fileDesc.titleStmt.titles?.at(0)?.$;

	if (!title) return label;
	if (!persons.at(0)?.name) return title;

	return `${title} – ${persons[0]!.name}`;
}

function resolveAudioAvailability(
	item: TEI,
	resolvedDataType: string,
	durationInSeconds: number | undefined,
): string {
	if (!durationInSeconds || resolvedDataType === "Feature" || resolvedDataType === "Profile") {
		return "restricted";
	}

	return item.teiHeader?.fileDesc.publicationStmt.availability?.["@status"] ?? "unknown";
}

function resolveCoordinates(item: TEI): [number, number] | undefined {
	const location = item.teiHeader?.profileDesc?.settingDesc?.place?.location;
	const value = location?.geo.$;
	if (!value) return undefined;
	const [latitude, longitude] = value.split(",").map((coordinate) => Number(coordinate.trim()));
	if (
		latitude == null ||
		longitude == null ||
		!Number.isFinite(latitude) ||
		!Number.isFinite(longitude) ||
		Math.abs(latitude) > 90 ||
		Math.abs(longitude) > 180
	)
		return undefined;
	return [longitude, latitude];
}

function extractMetadata(
	item: TEI,
	dataTypeCollection: string,
	corpusMetadata: TeiHeader | undefined,
	geoPlaceIndex: Map<string, PlaceMetadata>,
	indexes: MetadataIndexes,
	diagnostics: Array<ValidationDiagnostic>,
): simpleTEIMetadata | null {
	const teiHeader = item.teiHeader;
	const resolvedDataType = resolveDataType(dataTypeCollection);
	const durationInSeconds = parseDurationInSeconds(item);
	const placeSettlement = resolvePlaceSettlement(item);
	const persons = extractPersons(item, indexes);
	const label = resolveLabel(item, resolvedDataType, persons, placeSettlement);
	const title = resolveTitle(item, label, persons);
	const responsibilityData = buildResponsibilityData(item, indexes);
	const rawTriggerWarningNotes: unknown = item.teiHeader?.fileDesc.notesStmt?.note;
	const triggerWarningNotes: Array<unknown> =
		rawTriggerWarningNotes == null
			? []
			: Array.isArray(rawTriggerWarningNotes)
				? rawTriggerWarningNotes
				: [rawTriggerWarningNotes];
	const triggerWarnings = triggerWarningNotes.flatMap((candidate): Array<string> => {
		if (
			typeof candidate !== "object" ||
			candidate === null ||
			!("@type" in candidate) ||
			!("$" in candidate)
		) {
			return [];
		}

		const type = candidate["@type"];
		const text = candidate.$;
		if (type !== "triggerWarning" || typeof text !== "string") return [];

		const warning = text.trim();
		return warning === "" ? [] : [warning];
	});
	const parsedItem = SimpleTEIMetadataSchema.safeParse({
		// Note that there could be several idnos here. The one we need has a type ending in "CorpusID".
		// At the moment we only need to care about one idno.
		id: teiHeader?.fileDesc.publicationStmt.idno?.$ ?? item["@id"] ?? "no_id",
		teiSource_idno: teiHeader?.fileDesc.publicationStmt.teiSource_idno?.$,
		triggerWarnings,
		recordingDate: teiHeader?.fileDesc.sourceDesc.recordingStmt?.recording.date?.["@when"],
		pubDate: teiHeader?.fileDesc.publicationStmt.date?.$ ?? "unknown",
		dataType: resolvedDataType,
		label,
		title,
		responsibilities: Array.from(responsibilityData, ([role, people]) => ({ role, people })),
		author: responsibilityData.get("author") ?? [],
		recording: responsibilityData.get("recording") ?? [],
		principal: responsibilityData.get("principal") ?? [],
		transcription: responsibilityData.get("transcription") ?? [],
		"transfer to ELAN": responsibilityData.get("transfer to ELAN") ?? [],
		place: resolvePlaceMetadata(item, placeSettlement, geoPlaceIndex),
		person: persons,
		resp:
			resolvedDataType === "CorpusText" &&
			!teiHeader?.fileDesc.sourceDesc.recordingStmt?.recording.respStmt
				? "Unknown"
				: resolveRecordingResponsibilityName(item, indexes),
		category: resolveCategory(item, resolvedDataType, corpusMetadata),
		duration: formatDuration(durationInSeconds),
		audioAvailability: resolveAudioAvailability(item, resolvedDataType, durationInSeconds),
		"@hasTEIw": item["@hasTEIw"] === "true" ? "true" : "false",
		geoSource: dataTypeCollection,
		geoReference: teiHeader?.profileDesc?.settingDesc?.place?.["@sameAs"],
		coordinates: resolveCoordinates(item),
		publication: buildPublication(item),
	});

	if (parsedItem.success) {
		return parsedItem.data;
	}

	diagnostics.push(diagnostic("metadata", item, item["@id"] ?? "unknown", parsedItem.error));
	return null;
}

function findCorpusMetadata(items: Array<TeiCorpus>): TeiHeader | undefined {
	return items.find((item) => item.teiHeader && item["@id"] === "vicav_corpus")?.teiHeader;
}

function buildSimpleItems(
	items: Array<TeiCorpus>,
	geoItems: Array<GeoPlaceSource> = [],
	diagnostics: Array<ValidationDiagnostic> = [],
): Array<simpleTEIMetadata> {
	const corpusMetadata = findCorpusMetadata(items);
	const geoPlaceIndex = buildGeoPlaceIndex(geoItems);
	const indexes = buildMetadataIndexes(corpusMetadata);

	return items.flatMap((teiCorpus) => {
		return (teiCorpus.TEIs ?? []).flatMap((tei) => {
			const metadata = extractMetadata(
				tei,
				teiCorpus["@id"] ?? "",
				corpusMetadata,
				geoPlaceIndex,
				indexes,
				diagnostics,
			);

			return metadata ? [metadata] : [];
		});
	});
}

export function getSimpleMetadataValue(
	item: simpleTEIMetadata,
	key: SimpleMetadataAccessorKey,
): string {
	return simpleMetadataAccessors[key].getValue(item);
}

function compareSimpleMetadataByLabel(a: simpleTEIMetadata, b: simpleTEIMetadata): number {
	return labelCollator.compare(a.label, b.label);
}

function sortRecordByKeys<T>(record: Record<string, T>): Record<string, T> {
	return Object.keys(record)
		.sort((a, b) => labelCollator.compare(a, b))
		.reduce<Record<string, T>>((sortedRecord, key) => {
			sortedRecord[key] = record[key]!;
			return sortedRecord;
		}, {});
}

export function groupSimpleItems(
	items: Array<simpleTEIMetadata>,
	options: GroupSimpleItemsOptions,
): GroupedSimpleItemsByCountry {
	const sort = options.sort ?? compareSimpleMetadataByLabel;
	const collectedItems = items
		.filter((item) => {
			const isAllowedDataType = options.dataTypes.includes(item.dataType);
			const matchesFilter =
				options.filterListBy === undefined ||
				getSimpleMetadataValue(item, options.filterListBy.key) === options.filterListBy.value;

			return isAllowedDataType && matchesFilter;
		})
		.toSorted(sort);
	const groupedItems = collectedItems.reduce<GroupedSimpleItemsByCountry>((grouped, item) => {
		const country = getSimpleMetadataValue(item, "country");
		const region = getSimpleMetadataValue(item, "region");
		const place = getSimpleMetadataValue(item, "settlement");
		const dataType = item.dataType;

		grouped[country] ??= {};
		grouped[country][region] ??= {};
		grouped[country][region][place] ??= {};
		grouped[country][region][place][dataType] ??= [];
		grouped[country][region][place][dataType].push(item);

		return grouped;
	}, {});

	return sortRecordByKeys(
		Object.fromEntries(
			Object.entries(groupedItems).map(([country, itemsByRegion]) => {
				return [
					country,
					sortRecordByKeys(
						Object.fromEntries(
							Object.entries(itemsByRegion).map(([region, itemsByPlace]) => {
								return [
									region,
									sortRecordByKeys(
										Object.fromEntries(
											Object.entries(itemsByPlace).map(([place, itemsByDataType]) => {
												return [place, sortRecordByKeys(itemsByDataType)];
											}),
										),
									),
								];
							}),
						),
					),
				];
			}),
		),
	);
}

interface CacheEntry {
	response: ProjectResponse;
	simpleItems: Array<simpleTEIMetadata>;
	persons: Array<Person>;
}

type FrozenCacheEntry = ReadonlyDeep<CacheEntry>;

/**
 * Upper bound for the module-scope parsed-corpus memo. In steady state only the current upstream
 * deployment's ETag is live; the headroom covers rolling deploys without retaining unbounded
 * multi-generation corpora in long-running Node worker processes.
 */
const PARSED_CORPUS_CACHE_CAP = 4;

/**
 * Memo of fully parsed corpora keyed on backend identity and the body-level `ETag` of the `/vicav/project` response,
 * which changes only when the upstream body changes. Module scope on purpose: Pinia stores are
 * recreated per SSR request, so only module state survives across requests in the same Node
 * process. Entries are shared by reference across concurrent requests and
 * deeply frozen at write time (see `setCachedParsedCorpus`) to keep that sharing safe.
 */
const parsedCorpusByEtag = new Map<string, FrozenCacheEntry>();

/**
 * In-flight parse promises keyed on ETag. Distinct from the memo above in scope, lifetime, and
 * purpose: this is a short-lived dedup structure that only ever holds ETags currently being parsed
 * (most importantly right after a deploy, when many concurrent SSR requests would otherwise each
 * run the full parse pipeline for the same new ETag) and is empty the rest of the time.
 */
const inFlightParses = new Map<string, Promise<FrozenCacheEntry>>();

let hasWarnedMissingEtag = false;
const preparedResponses = new WeakMap<object, FrozenCacheEntry>();

/**
 * Recursively freezes every nested object and array. Skips already frozen subtrees (cache entries
 * may share references) and guards against circular references.
 */
function deepFreeze(value: unknown, seen = new WeakSet<object>()): void {
	if (typeof value !== "object" || value === null || seen.has(value) || Object.isFrozen(value)) {
		return;
	}

	seen.add(value);

	for (const nestedValue of Object.values(value)) {
		deepFreeze(nestedValue, seen);
	}

	Object.freeze(value);
}

function getCachedParsedCorpus(etag: string): FrozenCacheEntry | undefined {
	const cached = parsedCorpusByEtag.get(etag);
	if (!cached) return undefined;

	// Move the entry to the most-recent position so the cap evicts the least recently used ETag.
	parsedCorpusByEtag.delete(etag);
	parsedCorpusByEtag.set(etag, cached);

	return cached;
}

/** Freeze plain data before sharing it across request stores. */
export function freezeCacheEntry(entry: CacheEntry): FrozenCacheEntry {
	deepFreeze(entry);

	return entry;
}

function setCachedParsedCorpus(etag: string, entry: CacheEntry): FrozenCacheEntry {
	const frozenEntry = freezeCacheEntry(entry);
	parsedCorpusByEtag.delete(etag);
	parsedCorpusByEtag.set(etag, frozenEntry);

	if (parsedCorpusByEtag.size > PARSED_CORPUS_CACHE_CAP) {
		const oldestEtag = parsedCorpusByEtag.keys().next().value;
		if (oldestEtag !== undefined) parsedCorpusByEtag.delete(oldestEtag);
	}

	return frozenEntry;
}

function diagnostic(
	source: ValidationDiagnostic["source"],
	item: unknown,
	index: string | number,
	error: z.ZodError,
): ValidationDiagnostic {
	const rawId = getRecordProperty(item, "@id");
	const itemId = typeof rawId === "string" ? rawId : undefined;
	const issues = error.issues.map(({ code, path, message }) => ({
		code,
		path: path.map((part) => (typeof part === "number" ? part : String(part))),
		message,
	}));
	return {
		id: JSON.stringify([source, index, itemId, issues]),
		source,
		index,
		...(typeof itemId === "string" ? { itemId } : {}),
		issues,
	};
}
function buildCacheEntry(input: ReadonlyProjectResponse): CacheEntry {
	const response = structuredClone(toRaw(input)) as ProjectResponse;
	const diagnostics: Array<ValidationDiagnostic> =
		response.projectConfig?._validationErrors?.filter((item) => item.source === "geojson") ?? [];
	const table = response.projectConfig?.staticData?.table ?? [];
	const parsed = parseRawItems(table, diagnostics);
	const simpleItems = buildSimpleItems(parsed, parseGeoItems(table, diagnostics), diagnostics);
	for (const [collectionIndex, collection] of (
		(input.projectConfig?._validationErrors ? [] : response.projectConfig?.staticData?.geo) ?? []
	).entries()) {
		collection.features = collection.features.map((feature, index) => {
			const result = GeoFeatureSchema.loose().safeParse(feature);
			if (!result.success)
				diagnostics.push(
					diagnostic(
						"geojson",
						feature,
						`${String(collectionIndex)}:${String(index)}`,
						result.error,
					),
				);
			return result.success ? result.data : null;
		}) as typeof collection.features;
	}
	if (response.projectConfig) response.projectConfig._validationErrors = diagnostics;
	return { response, simpleItems, persons: extractPersonList(findCorpusMetadata(parsed)) };
}
export async function prepareProject(
	input: ReadonlyProjectResponse,
	backendIdentity: string,
	options: { authenticated?: boolean } = {},
): Promise<FrozenCacheEntry> {
	const existing = preparedResponses.get(toRaw(input));
	if (existing) return existing;
	const etag = input.ETag;
	const key =
		etag && !options.authenticated
			? JSON.stringify([backendIdentity.replace(/\/$/, ""), etag])
			: null;
	if (!etag && !hasWarnedMissingEtag) {
		hasWarnedMissingEtag = true;
		console.warn(
			"[prepare-project] Project response carries no ETag; preparation is not memoized across requests.",
		);
	}
	if (!key) {
		const entry = freezeCacheEntry(buildCacheEntry(input));
		preparedResponses.set(entry.response, entry);
		return entry;
	}
	const cached = getCachedParsedCorpus(key);
	if (cached) return cached;
	let pending = inFlightParses.get(key);
	if (!pending) {
		pending = Promise.resolve().then(() => setCachedParsedCorpus(key, buildCacheEntry(input)));
		inFlightParses.set(key, pending);
	}
	try {
		const entry = await pending;
		preparedResponses.set(entry.response, entry);
		return entry;
	} finally {
		if (inFlightParses.get(key) === pending) inFlightParses.delete(key);
	}
}
