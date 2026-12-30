// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref } from "vue";

import type { DictQueryWindowItem } from "@/types/global.ts";

import DictQueryWindowContent from "./dict-query-window-content.vue";

const { useDictsEntriesMock, getDictByIdMock } = vi.hoisted(() => ({
	getDictByIdMock: vi.fn(() => Promise.resolve(undefined as unknown)),
	useDictsEntriesMock: vi.fn((_params: { queryParams: unknown }) => ({
		data: ref(null),
		error: ref(null),
		isPending: ref(false),
		isPlaceholderData: ref(false),
	})),
}));

mockNuxtImport("useDictStore", () => () => ({
	initialize: () => Promise.resolve(),
	getDictById: getDictByIdMock,
}));
mockNuxtImport("useDictsEntries", () => useDictsEntriesMock);

describe("dictionary window query replacement", () => {
	it("follows linked entries in the current window and restores the source results", async () => {
		getDictByIdMock.mockResolvedValueOnce({
			id: "test-dict",
			queryTemplates: new Map(),
			specialCharacters: [],
		});
		const results = (id: string, target?: string) => ({
			page: "1",
			page_size: "25",
			_embedded: {
				entries: [
					{
						id,
						lemma: id,
						_links: { self: { href: "/entry" } },
						entry: {
							entry: {
								"@id": id,
								sense: {
									example_cit: {
										quote: target
											? { $$: [{ exPart_seg: { "@corresp": `#${target}`, $: target } }] }
											: { $: id },
									},
								},
							},
						},
					},
				],
			},
		});
		for (const [id, target] of [["source", "first"], ["first", "second"], ["second"]]) {
			useDictsEntriesMock.mockReturnValueOnce({
				data: ref(results(String(id), target)),
				error: ref(null),
				isPending: ref(false),
				isPlaceholderData: ref(false),
			} as unknown as ReturnType<typeof useDictsEntriesMock>);
		}
		const params = reactive({
			textId: "test-dict",
			queryString: "",
			isTextInputManual: true,
			isQueryVisible: false,
			queryParams: { q: "lemma=source" },
		});
		const wrapper = await mountSuspended(DictQueryWindowContent, { props: { params } });
		const button = (label: string) => {
			const match = wrapper
				.findAll("button")
				.find((item) => item.text() === label && item.isVisible());
			if (!match) throw new Error(`Missing button: ${label}`);
			return match;
		};
		await button("first").trigger("click");
		expect(useDictsEntriesMock.mock.calls.at(-1)?.[0]).toMatchObject({
			dictId: "test-dict",
			queryParams: { q: "sid=first" },
		});
		await button("second").trigger("click");
		expect(useDictsEntriesMock.mock.calls.at(-1)?.[0]).toMatchObject({
			dictId: "test-dict",
			queryParams: { q: "sid=second" },
		});
		await button("Back").trigger("click");
		expect(button("second").isVisible()).toBe(true);
		await button("Back").trigger("click");
		expect(button("first").isVisible()).toBe(true);
		expect(params.queryParams.q).toBe("lemma=source");
		wrapper.unmount();
	});

	it("shows an empty result message for the API's no-results response", async () => {
		getDictByIdMock.mockResolvedValueOnce({
			id: "test-dict",
			queryTemplates: new Map(),
			specialCharacters: [],
		});
		useDictsEntriesMock.mockReturnValueOnce({
			data: ref(null),
			error: ref({ status: 404, error: { detail: "Your query did not yield any items." } }),
			isPending: ref(false),
			isPlaceholderData: ref(false),
		} as unknown as ReturnType<typeof useDictsEntriesMock>);
		const wrapper = await mountSuspended(DictQueryWindowContent, {
			props: {
				params: reactive({
					textId: "test-dict",
					queryString: "",
					isTextInputManual: true,
					isQueryVisible: false,
					queryParams: { q: "lemma=missing" },
				}),
			},
		});

		expect(wrapper.text()).toContain("No dictionary entries found.");
		wrapper.unmount();
	});

	it("updates the active query without remounting and clears the previous entry and pagination", async () => {
		const params = reactive<DictQueryWindowItem["params"]>({
			textId: "test-dict",
			queryString: "",
			isTextInputManual: true,
			isQueryVisible: true,
			queryParams: { id: "old-entry", page: 3, pageSize: 20 },
		});
		const wrapper = await mountSuspended(DictQueryWindowContent, { props: { params } });
		const activeQuery = useDictsEntriesMock.mock.calls.at(-1)?.[0];
		const replacement = reactive({ ...params, queryParams: { q: "lemma=new" } });

		await wrapper.setProps({ params: replacement });
		await nextTick();

		expect(activeQuery).toMatchObject({ queryParams: { q: "lemma=new", page: 1 } });
		expect(replacement.queryParams).not.toHaveProperty("id");
		expect(replacement.queryParams).not.toHaveProperty("pageSize");
		expect(replacement.queryParams.q).toBe("lemma=new");

		await wrapper.setProps({
			params: reactive({ ...params, queryParams: { id: "new-entry" } }),
		});
		await nextTick();

		expect(activeQuery).toMatchObject({ queryParams: { id: "new-entry", page: 1 } });
		expect(activeQuery?.queryParams).not.toHaveProperty("q");
		wrapper.unmount();
	});
});
