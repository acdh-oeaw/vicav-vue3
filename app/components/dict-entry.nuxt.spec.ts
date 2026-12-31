// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

import type { RestVLEEntry } from "@/lib/api-client";

import DictEntry from "./dict-entry.vue";

const { openOrUpdateWindow, useProjectInfo } = vi.hoisted(() => ({
	openOrUpdateWindow: vi.fn(),
	useProjectInfo: vi.fn(),
}));

mockNuxtImport("useOpenOrUpdateWindow", () => {
	return () => openOrUpdateWindow;
});

mockNuxtImport("useProjectInfo", () => useProjectInfo);

const mockProjectTitle = (title: string | undefined) => {
	useProjectInfo.mockReturnValue({ data: ref({ projectConfig: { title } }) });
};

beforeEach(() => {
	mockProjectTitle("SHAWI");
});

afterEach(() => {
	openOrUpdateWindow.mockReset();
});

describe("dictionary entry corpus search", () => {
	it("preserves mixed example text and opens only other entries", async () => {
		const entry = {
			id: "VDEA.0aamin_002",
			lemma: "believe",
			_links: { self: { href: "/example" } },
			entry: {
				entry: {
					"@id": "VDEA.0aamin_002",
					sense: {
						example_cit: {
							quote: {
								"@lang": "ar-Latn",
								"@space": "preserve",
								$$: [
									{ $: "in-nās dōl " },
									{ exPart_seg: { "@corresp": "#VDEA.0aamin_002", $: "āminu" } },
									{ $: " bi-" },
									{ exPart_seg: { "@corresp": "#VDEA.hadaf_001", $: "ʔahdāf" } },
									{ $: "." },
								],
							},
						},
					},
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		const mark = wrapper.get("mark");
		expect(mark.text()).toBe("āminu");
		expect(mark.element.parentElement?.textContent).toBe("in-nās dōl āminu bi-ʔahdāf.");
		const link = wrapper.findAll("button").find((button) => button.text() === "ʔahdāf");
		expect(link).toBeDefined();
		await link?.trigger("click");
		expect(wrapper.emitted("lookup")).toEqual([["VDEA.hadaf_001", link?.element]]);
	});

	it("labels the verb form within the grammar brackets", async () => {
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: {
				entry: {
					inflected_form: {
						orth: { $: "inflected" },
						gramGrp: {
							derivedVerbClass_gram: { $: "II" },
							number_gram: { $: "singular" },
							msd_gram: { $: "perfect" },
						},
					},
					gramGrp: {
						pos_gram: { $: "verb" },
						derivedVerbClass_gram: { $: "II" },
						number_gram: { $: "singular" },
					},
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		expect(wrapper.text()).toContain("verb (Form: II, singular)");
		expect(wrapper.text()).toContain("inflected (perfect, Form: II, singular)");
	});

	it("italicizes Arabic Latin lemma forms", async () => {
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: {
				entry: {
					lemma_form: { orth: { "@lang": "ar-Latn", $: "example" } },
					lemmaVariant_form: {
						orth: { "@lang": "ar-Arab", $: "مثال" },
						variant_form: {
							orth: { $: "first nested" },
							variant_form: { orth: { $: "deep nested" } },
						},
					},
					inflected_form: { orth: { $: "inflected" } },
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		const forms = wrapper.findAll("header .text-2xl");
		expect(forms[0]?.classes()).toContain("italic");
		expect(forms).toHaveLength(1);
		expect(wrapper.get("header").text()).not.toContain("مثال");
		expect(wrapper.text().indexOf("Variant Forms")).toBeLessThan(
			wrapper.text().indexOf("Infl. Forms"),
		);
		expect(wrapper.text()).toContain("مثال");
		const variantSection = wrapper
			.findAll("section")
			.find((section) => section.text().includes("مثال"));
		expect(variantSection?.text()).toContain("first nested");
		expect(variantSection?.text()).toContain("deep nested");
	});

	it("shows noun gender immediately after the word class", async () => {
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: {
				entry: {
					"@root": "bqr",
					gramGrp: {
						pos_gram: { $: "collectiveNoun" },
						gender_gram: { $: "feminine" },
						synRoot_gram: { $: "bgr" },
					},
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		expect(wrapper.text()).toContain("collectiveNoun (feminine), √bgr");
		expect(wrapper.text()).toContain("√bgr, √bqr");
	});

	it.each([
		{
			name: "a single root",
			grammar: { root_gram: { $: "ktb" } },
			expected: "noun, √ktb",
		},
		{
			name: "paired roots in source order",
			grammar: { root_grams: [{ $: "šhd" }, { $: "شهد" }] },
			expected: "noun, √šhd, √شهد",
		},
		{
			name: "the deprecated roots element",
			grammar: { roots_gram: { $: "ktb" } },
			expected: "noun, √ktb",
		},
		{
			name: "synchronic and diachronic roots",
			grammar: { synRoot_gram: { $: "ʔdn" }, diaRoot_gram: { $: "ʔḏn" } },
			expected: "noun, √ʔdn, Diachron: √ʔḏn",
		},
		{
			name: "no root for a placeholder",
			grammar: { root_gram: { $: "-" } },
			expected: "noun",
		},
	])("shows $name in the header grammar", async ({ grammar, expected }) => {
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: { entry: { gramGrp: { pos_gram: { $: "noun" }, ...grammar } } },
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		expect(wrapper.get("header .text-lg:not(.flex)").text()).toBe(expected);
	});

	it("renders each bibliography reference in form, translation and example source lists", async () => {
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: {
				entry: {
					lemma_form: { "@source": " #one   #two #missing ", orth: { $: "example" } },
					sense: {
						translationEquivalent_cit: {
							"@source": "#one #two",
							form: { orth: { "@lang": "en", $: "meaning" } },
						},
						example_cit: { "@source": "#one #two", quote: { $: "example quote" } },
					},
					listBibl: [
						{ "@id": "one", title: { $: "First" } },
						{ "@id": "two", title: { $: "Second" } },
					],
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		expect(wrapper.findAll('button[aria-label^="Open bibliography results for"]')).toHaveLength(6);
		expect(wrapper.find('button[aria-label="Open bibliography results for First"]').exists()).toBe(
			true,
		);
		expect(wrapper.find('button[aria-label="Open bibliography results for Second"]').exists()).toBe(
			true,
		);
	});

	it("shows etymology languages after the senses", async () => {
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: {
				entry: {
					sense: { translationEquivalent_cit: { form: { orth: { "@lang": "en", $: "meaning" } } } },
					etym: { etymon_cit: { form: { orth: { "@lang": "tr", $: "badem" } } } },
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		expect(wrapper.text().indexOf("meaning")).toBeLessThan(wrapper.text().indexOf("Etymology"));
		expect(wrapper.text()).toContain("badem (Turkish)");
		expect(wrapper.get('[lang="tr"]').text()).toBe("badem");
	});

	it("renders derivative forms and variants below inflected forms", async () => {
		const entry = {
			id: "DShaAr.begar_00000",
			lemma: "begar",
			type: "entry",
			_links: { self: { href: "/restvle/dicts/dc_shawi_eng/entries/DShaAr.begar_00000" } },
			entry: {
				entry: {
					inflected_form: { orth: { $: "begar" } },
					derivative_form: {
						orth: { $: "bgara" },
						gramGrp: { pos_gram: { $: "unitNoun" } },
						geographic_usg: { place_name: { $: "Harran-Urfa" } },
						variant_forms: [
							{
								orth: { $: "bgaṛa" },
								geographic_usg: { place_name: { $: "Mayadin" } },
								variant_form: { orth: { $: "nested" } },
							},
						],
					},
				},
			},
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });
		const text = wrapper.text();
		expect(text.indexOf("Infl. Forms")).toBeLessThan(text.indexOf("Derived Forms"));
		expect(text).toContain("bgara");
		expect(text).toContain("unitNoun");
		expect(text).toContain("Harran-Urfa");
		expect(text).toContain("bgaṛa");
		expect(text).toContain("Mayadin");
		expect(text).toContain("nested");
		expect(text.match(/unitNoun/g)).toHaveLength(3);
	});

	it("opens a corpus query using the dictionary identifier", async () => {
		const entry = {
			id: "DShaAr.wakt_001",
			lemma: "wakt",
			type: "entry",
			_links: { self: { href: "/restvle/dicts/dict/entries/DShaAr.wakt_001" } },
			entry: { entry: {} },
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });

		await wrapper.get('button[aria-label="search lemma in corpus"]').trigger("click");

		expect(openOrUpdateWindow).toHaveBeenCalledWith(
			expect.objectContaining({
				params: {
					queryString:
						'[dict="dict:DShaAr.wakt_001"] | <seg lemmaRef="dict:DShaAr.wakt_001"/> containing []',
					mode: "text",
				},
			}),
			expect.any(String),
			true,
		);
	});

	it.each([
		{ title: "SHAWI", isShown: true },
		{ title: undefined, isShown: true },
		{ title: "VICAV3.0 - Vienna Corpus of Arabic Varieties", isShown: false },
	])("shows the corpus search for project title $title: $isShown", async ({ title, isShown }) => {
		mockProjectTitle(title);
		const entry = {
			id: "example",
			lemma: "example",
			type: "entry",
			_links: { self: { href: "/example" } },
			entry: { entry: {} },
		} as unknown as RestVLEEntry;
		const wrapper = await mountSuspended(DictEntry, { props: { entry } });

		expect(wrapper.find('button[aria-label="search lemma in corpus"]').exists()).toBe(isShown);
		expect(wrapper.find('a[aria-label="entry as xml"]').exists()).toBe(true);
	});
});
