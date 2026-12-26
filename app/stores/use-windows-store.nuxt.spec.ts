// @vitest-environment nuxt
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isReactive, nextTick, reactive } from "vue";

import { useOpenOrUpdateWindow } from "@/composables/use-open-or-update-window";
import * as windowArrangement from "@/utils/window-arrangement";
import { defineWindowControl } from "@/utils/window-controls.ts";
import { decodeWindowStates, encodeWindowStates } from "@/utils/window-state-codec";

import { useWindowsStore, type WindowState } from "./use-windows-store";

interface MockOptions {
	id: string;
	title: string;
	width?: number;
	index?: number;
	onclose: () => boolean;
	onfocus: () => void;
	onmove: () => void;
	onresize: () => void;
}
interface MockWindow {
	options: MockOptions;
	x: number;
	width: number;
	classes: Set<string>;
}
interface Navigation {
	path: string;
	query: Record<string, string>;
}
let disposeStore: (() => void) | undefined;
const mocks = vi.hoisted(() => ({
	route: { path: "/", query: {} },
	navigate: vi.fn<(location: Navigation) => Promise<void> | void>(),
	windows: [] as Array<MockWindow>,
}));
mockNuxtImport("useProjectInfo", () => () => ({
	data: {
		value: {
			projectConfig: {
				menu: {
					main: [
						{
							item: [
								{
									id: "li_configured",
									targetType: "Text",
									width: 600,
									params: { textId: "configured", showCitation: true },
								},
							],
						},
					],
				},
				panel: [{ targetType: "Text", title: "Initial", params: { textId: "initial" } }],
			},
		},
	},
	suspense: () => Promise.resolve(),
}));
mockNuxtImport("useGeojsonStore", () => () => ({ table: undefined }));
mockNuxtImport("useRoute", () => vi.fn());
mockNuxtImport("useRouter", () => vi.fn());
mockNuxtImport("navigateTo", () => vi.fn());
vi.mock("winbox", () => ({
	default: class {
		id: string;
		title: string;
		index = 1;
		x = 0;
		y = 0;
		width = 400;
		height = 300;
		dom = document.createElement("div");
		body = document.createElement("div");
		classes = new Set<string>();
		constructor(public options: MockOptions) {
			this.id = options.id;
			this.title = options.title;
			mocks.windows.push(this);
		}
		addControl({ index, class: className }: { index: number; class: string }) {
			const element = document.createElement("span");
			element.className = className;
			this.dom.insertBefore(element, this.dom.childNodes[index] ?? null);
		}
		addClass(name: string) {
			this.classes.add(name);
		}
		removeClass(name: string) {
			this.classes.delete(name);
		}
		focus() {
			return undefined;
		}
		setTitle(title: string) {
			this.title = title;
		}
		close() {
			this.options.onclose();
		}
		resize() {
			return this;
		}
		move() {
			return this;
		}
	},
}));
vi.mock("@/utils/window-arrangement", () => ({
	maximize: vi.fn(),
	none: vi.fn(),
	smartTile: vi.fn(),
	columnFiveFlex: vi.fn(),
	splitDataListsAndMap: vi.fn(),
}));
vi.mock("@/utils/window-body-focus.ts", () => ({
	enableWindowBodyKeyboardScrollFocus: vi.fn(),
	focusWindowBodyKeyboardScrollTarget: vi.fn(),
}));

async function persist() {
	await nextTick();
	await vi.advanceTimersByTimeAsync(150);
	await nextTick();
}
function text(title = "Text") {
	return { targetType: "Text" as const, params: { textId: "one" }, title };
}

describe("window opening and persistence", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.mocked(navigateTo).mockImplementation((location) => mocks.navigate(location as Navigation));
		vi.mocked(useRoute).mockImplementation(
			() => reactive(mocks.route) as ReturnType<typeof useRoute>,
		);
		vi.mocked(useRouter).mockImplementation(
			() => ({ push: mocks.navigate }) as unknown as ReturnType<typeof useRouter>,
		);
		vi.mocked(windowArrangement.columnFiveFlex).mockClear();
		vi.mocked(windowArrangement.smartTile).mockClear();
		setActivePinia(createPinia());
		mocks.navigate.mockReset();
		mocks.windows.length = 0;
		mocks.route.path = "/";
		mocks.route.query = {};
		const root = document.createElement("div");
		root.id = windowRootId;
		root.getBoundingClientRect = () => ({ width: 1200, height: 800 }) as DOMRect;
		document.body.append(root);
	});
	afterEach(() => {
		disposeStore?.();
		document.getElementById(windowRootId)?.remove();
		vi.useRealTimers();
	});
	it("uses a temporary map/list split, then smart tiles on a new window", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		vi.mocked(windowArrangement.splitDataListsAndMap).mockClear();
		store.addWindow({
			targetType: "DataList",
			title: "List",
			params: { dataTypes: ["SampleText"] },
		});
		store.addWindow({
			targetType: "WMap",
			title: "Map",
			params: { endpoint: "data_markers", queryString: "" },
		});
		store.arrangeDataListsAndMap();
		await nextTick();
		expect(store.arrangement).toBe("none");
		expect(windowArrangement.splitDataListsAndMap).toHaveBeenCalledTimes(1);
		store.arrangeWindows();
		expect(windowArrangement.splitDataListsAndMap).toHaveBeenCalledTimes(1);
		store.addWindow(text());
		await nextTick();
		expect(store.arrangement).toBe("smart-tile");
		expect(windowArrangement.smartTile).toHaveBeenLastCalledWith(
			expect.anything(),
			expect.arrayContaining([...store.registry.values()]),
		);
	});
	it("restores smart tiling when an existing window is reopened", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		store.addWindow(text());
		store.addWindow({
			targetType: "DataList",
			title: "List",
			params: { dataTypes: ["SampleText"] },
		});
		store.addWindow({
			targetType: "WMap",
			title: "Map",
			params: { endpoint: "data_markers", queryString: "" },
		});
		store.arrangeDataListsAndMap();
		await nextTick();
		store.openWindow(text());
		await nextTick();
		expect(store.arrangement).toBe("smart-tile");
		expect(windowArrangement.smartTile).toHaveBeenLastCalledWith(
			expect.anything(),
			expect.arrayContaining([...store.registry.values()]),
		);
	});
	it.each(["list", "map"])(
		"restores smart tiling immediately when the %s closes",
		async (closing) => {
			const store = useWindowsStore();
			disposeStore = () => {
				store.$dispose();
			};
			const list = store.addWindow({
				targetType: "DataList",
				title: "List",
				params: { dataTypes: ["SampleText"] },
			})!;
			const map = store.addWindow({
				targetType: "WMap",
				title: "Map",
				params: { endpoint: "data_markers", queryString: "" },
			})!;
			store.arrangeDataListsAndMap();
			await nextTick();
			vi.mocked(windowArrangement.smartTile).mockClear();
			store.removeWindow(closing === "list" ? list.id : map.id);
			expect(store.arrangement).toBe("smart-tile");
			expect(windowArrangement.smartTile).toHaveBeenCalledWith(expect.anything(), [
				closing === "list" ? map : list,
			]);
		},
	);
	it("keeps the temporary layout until the last data list closes", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const first = store.addWindow({
			targetType: "DataList",
			title: "First",
			params: { dataTypes: ["SampleText"] },
		})!;
		const second = store.addWindow({
			targetType: "DataList",
			title: "Second",
			params: { dataTypes: ["Profile"] },
		})!;
		store.addWindow({
			targetType: "WMap",
			title: "Map",
			params: { endpoint: "data_markers", queryString: "" },
		});
		store.arrangeDataListsAndMap();
		await nextTick();
		vi.mocked(windowArrangement.smartTile).mockClear();
		vi.mocked(windowArrangement.splitDataListsAndMap).mockClear();
		store.removeWindow(first.id);
		await nextTick();
		expect(store.arrangement).toBe("none");
		expect(windowArrangement.smartTile).not.toHaveBeenCalled();
		expect(windowArrangement.splitDataListsAndMap).toHaveBeenCalledWith(expect.anything(), [
			...store.registry.values(),
		]);
		store.removeWindow(second.id);
		expect(store.arrangement).toBe("smart-tile");
		expect(windowArrangement.smartTile).toHaveBeenCalled();
	});
	it("reuses dictionary identity and fully replaces parameters with defaults", () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const first = store.openWindow({
			targetType: "DictQuery",
			title: "Entry",
			params: {
				textId: "dict",
				queryString: "a",
				queryParams: { id: "entry" },
				isQueryVisible: false,
			},
		});
		const second = store.openWindow({
			targetType: "DictQuery",
			title: "Search",
			params: { textId: "dict", queryString: "b" },
		});
		expect(second).toBe(first);
		expect(second?.params).toMatchObject({ isQueryVisible: true });
		expect(second?.params).not.toHaveProperty("queryParams");
		expect(second?.label).toBe("Search");
	});
	it("persists parameter replacement without a focus event and batches geometry events", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const window = store.openWindow(text())!;
		expect(isReactive(window.winbox)).toBe(false);
		await persist();
		mocks.navigate.mockClear();
		store.openWindow({ ...text("Changed"), params: { textId: "one", showCitation: true } });
		mocks.windows[0]!.x = 240;
		mocks.windows[0]!.options.onmove();
		mocks.windows[0]!.width = 600;
		mocks.windows[0]!.options.onresize();
		await persist();
		expect(mocks.navigate).toHaveBeenCalledTimes(1);
		const states = decodeWindowStates(mocks.navigate.mock.calls[0]![0].query.w!);
		expect(states[0]).toMatchObject({ title: "Changed", params: { showCitation: true } });
		expect(window.label).toBe("Changed");
	});
	it("preserves explicit duplicates during restoration and Unicode", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		store.openWindow(text("العربية"), { reuse: false });
		store.openWindow(text("ä"), { reuse: false });
		await persist();
		mocks.route.query = mocks.navigate.mock.calls.at(-1)![0].query;
		await store.restoreState();
		expect(windowArrangement.columnFiveFlex).toHaveBeenCalled();
		expect(windowArrangement.smartTile).not.toHaveBeenCalled();
		expect(store.registry.size).toBe(2);
		expect([...store.registry.values()].map((window) => window.label)).toEqual(["العربية", "ä"]);
	});
	it("reuses sample data type and supports explicit new windows", () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const state = {
			targetType: "ExploreSamples" as const,
			title: "Samples",
			params: { dataType: "SampleText" as const, word: "one" },
		};
		const first = store.openWindow(state);
		expect(store.openWindow({ ...state, params: { ...state.params, word: "two" } })).toBe(first);
		store.openWindow(state, { reuse: false });
		expect(store.registry.size).toBe(2);
	});
	it("cancels pending writes when leaving home", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		store.openWindow(text());
		mocks.route.path = "/imprint";
		await persist();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});
	it("falls back to initial state for malformed URLs", async () => {
		mocks.route.query = { w: encodeWindowStates([]).slice(1), a: "none" };
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		await store.restoreState();
		await persist();
		expect(store.registry.size).toBe(1);
		expect(mocks.navigate).toHaveBeenCalledTimes(1);
	});
	it("ignores malformed entries and missing roots", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		expect(store.openWindow(null as unknown as WindowState)).toBeUndefined();
		expect(store.openWindow({ targetType: "Text" } as WindowState)).toBeUndefined();
		mocks.route.query = { w: encodeWindowStates([null, 3, text()]), a: "none" };
		await store.restoreState();
		expect(store.registry.size).toBe(1);
		document.getElementById(windowRootId)?.remove();
		expect(store.openWindow(text(), { reuse: false })).toBeUndefined();
	});
	it("selects the most recently focused duplicate", () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const first = store.openWindow(text(), { reuse: false })!;
		store.openWindow(text(), { reuse: false });
		mocks.windows[0]!.options.onfocus();
		expect(store.addWindow(text())).toBe(first);
	});
	it("suppresses unchanged URLs and excluded derived map layers", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const window = store.openWindow({
			targetType: "WMap",
			params: { endpoint: "data_markers", queryString: "" },
			title: "Map",
		})!;
		await persist();
		mocks.route.query = mocks.navigate.mock.calls.at(-1)![0].query;
		mocks.navigate.mockClear();
		if (window.targetType === "WMap") window.params.dataListLayers = [];
		await persist();
		expect(mocks.navigate).not.toHaveBeenCalled();
		mocks.windows[0]!.options.onmove();
		await persist();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});
	it("persists enabledDatasets while stripping derived map layers", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const window = store.openWindow({
			targetType: "WMap",
			params: {
				endpoint: "data_markers",
				queryString: "",
				enabledDatasets: ["configured:corpus"],
			},
			title: "Map",
		})!;
		if (window.targetType === "WMap") window.params.dataListLayers = [];
		await persist();
		expect(decodeWindowStates(mocks.navigate.mock.calls.at(-1)![0].query.w!)[0]).toMatchObject({
			params: { enabledDatasets: ["configured:corpus"] },
		});
		expect(decodeWindowStates(mocks.navigate.mock.calls.at(-1)![0].query.w!)[0]).not.toHaveProperty(
			"params.dataListLayers",
		);
	});
	it("recovers after failed navigation", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		mocks.navigate.mockRejectedValueOnce(new Error("Navigation failed"));
		store.openWindow(text());
		await persist();
		store.openWindow(text("Retry"));
		await persist();
		expect(mocks.navigate).toHaveBeenCalledTimes(2);
		log.mockRestore();
	});
	it("queues navigation and keeps the latest state", async () => {
		let resolve: (() => void) | undefined;
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		mocks.navigate.mockImplementationOnce(
			() =>
				new Promise<void>((done) => {
					resolve = done;
				}),
		);
		store.openWindow(text());
		await persist();
		store.openWindow(text("Second"));
		await persist();
		expect(mocks.navigate).toHaveBeenCalledTimes(1);
		store.openWindow(text("Latest"));
		await persist();
		resolve?.();
		await vi.advanceTimersByTimeAsync(0);
		expect(mocks.navigate).toHaveBeenCalledTimes(2);
		expect(decodeWindowStates(mocks.navigate.mock.calls[1]![0].query.w!)[0]).toMatchObject({
			title: "Latest",
		});
	});
	it("resolves configured text defaults before validation and keeps incoming overrides", () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const window = store.openWindow({
			targetType: "Text",
			title: "Configured",
			params: { textId: "configured" },
		})!;
		expect(window.params).toMatchObject({ showCitation: true });
		expect(mocks.windows[0]!.options.width).toBe(600);
		const reused = store.openWindow({
			targetType: "Text",
			title: "Override",
			params: { textId: "configured", showCitation: false },
		});
		expect(reused).toBe(window);
		expect(window.params).toMatchObject({ showCitation: false });
	});
	it("resets highlights and cancels their timers on close", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const window = store.openWindow(text())!;
		store.openWindow(text(), { highlight: true });
		expect(mocks.windows[0]!.classes.has("highlighted")).toBe(true);
		await vi.advanceTimersByTimeAsync(500);
		store.openWindow(text(), { highlight: true });
		await vi.advanceTimersByTimeAsync(600);
		expect(mocks.windows[0]!.classes.has("highlighted")).toBe(true);
		store.removeWindow(window.id);
		await vi.advanceTimersByTimeAsync(1000);
		expect(mocks.windows[0]!.classes.has("highlighted")).toBe(true);
		expect(store.registry.size).toBe(0);
	});
	it("persists citation, pagination, arrangement, and removal", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const window = store.openWindow({
			targetType: "ExploreSamples",
			title: "Samples",
			params: { dataType: "SampleText" },
		})!;
		await persist();
		mocks.navigate.mockClear();
		store.updateWindowParams(window.id, { dataType: "SampleText", showCitation: true, page: 2 });
		store.setWindowArrangement("none");
		await persist();
		expect(mocks.navigate).toHaveBeenCalledTimes(1);
		expect(mocks.navigate.mock.calls[0]![0].query.a).toBe("none");
		expect(decodeWindowStates(mocks.navigate.mock.calls[0]![0].query.w!)[0]).toMatchObject({
			params: { showCitation: true, page: 2 },
		});
		store.removeWindow(window.id);
		await persist();
		expect(decodeWindowStates(mocks.navigate.mock.calls.at(-1)![0].query.w!)).toEqual([]);
	});
	describe("title bar controls", () => {
		function controls(window: ReturnType<ReturnType<typeof useWindowsStore>["openWindow"]>) {
			return [...(window!.winbox.dom as HTMLElement).querySelectorAll<HTMLElement>("span")];
		}

		it("shows a single map control on the variety data list", async () => {
			const window = useWindowsStore().openWindow({
				targetType: "ListMap",
				title: "List",
				params: { queryString: "" },
			});
			await nextTick();
			expect(controls(window).map(({ title }) => title)).toEqual(["Open map"]);
		});

		it("shows the TEI control only with a source and opens the current one", async () => {
			const open = vi.spyOn(globalThis.window, "open").mockReturnValue(null);
			const store = useWindowsStore();
			const window = store.openWindow({ ...text(), params: { textId: "one", teiSource: "" } })!;
			await nextTick();
			expect(controls(window).map(({ title }) => title)).toEqual(["Show citation"]);

			for (const teiSource of ["https://example.org/1", "https://example.org/2"]) {
				store.updateWindowParams(window.id, { textId: "one", teiSource });
				await nextTick();
				expect(controls(window)).toHaveLength(2);
				controls(window)[1]!.click();
				expect(open).toHaveBeenLastCalledWith(teiSource, "_blank");
			}
			open.mockRestore();
		});

		it("switches the map state of data lists", async () => {
			const window = useWindowsStore().openWindow({
				targetType: "DataList",
				title: "List",
				params: { dataTypes: ["CorpusText"] },
			});
			await nextTick();
			const control = controls(window)[0]!;
			expect(control.getAttribute("aria-pressed")).toBe("false");
			control.click();
			await nextTick();
			expect(control.getAttribute("aria-pressed")).toBe("true");
			expect(control.title).toBe("Remove from map");
		});

		it("registers, replaces and unregisters controls of open windows", async () => {
			const store = useWindowsStore();
			const window = store.openWindow(text());
			const create = (title: string, click = vi.fn()) =>
				defineWindowControl({
					id: "extra",
					targetTypes: ["Text"],
					className: "wb-map",
					order: 10,
					title,
					click,
				});
			const titles = async () => {
				await nextTick();
				return controls(window).map(({ title }) => title);
			};
			const unregisterFirst = store.registerWindowControl(create("First"));
			expect(await titles()).toEqual(["First", "Show citation"]);
			const click = vi.fn();
			const unregisterSecond = store.registerWindowControl(create("Second", click));
			expect(await titles()).toEqual(["Second", "Show citation"]);
			controls(window)[0]!.click();
			expect(click).toHaveBeenCalledTimes(1);
			unregisterFirst();
			expect(await titles()).toEqual(["Second", "Show citation"]);
			unregisterSecond();
			expect(await titles()).toEqual(["Show citation"]);
		});
	});

	it("restores the legacy z geometry field", async () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		mocks.route.query = { w: encodeWindowStates([{ ...text(), z: 17 }]), a: "none" };
		await store.restoreState();
		expect(mocks.windows[0]!.options.index).toBe(17);
	});
	it("delegates the opening facade to the same store identity", () => {
		const store = useWindowsStore();
		disposeStore = () => {
			store.$dispose();
		};
		const first = store.addWindow(text());
		const open = useOpenOrUpdateWindow();
		const second = open(
			{
				targetType: "Text",
				params: { textId: "one", showCitation: true },
				id: "incoming",
				label: "Incoming",
			},
			"Updated",
			true,
		);
		expect(second).toBe(first);
		expect(store.registry.size).toBe(1);
		expect(second?.label).toBe("Updated");
	});
});
