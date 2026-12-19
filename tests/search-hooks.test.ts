import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-secure-store", () => ({
	WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
	getItemAsync: () => Promise.resolve(null),
	setItemAsync: () => Promise.resolve(),
	deleteItemAsync: () => Promise.resolve(),
}));

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => {
		const entries = new Map<string, string>();
		return {
			getString: (key: string) => entries.get(key),
			set: (key: string, value: string) => {
				entries.set(key, value);
			},
			remove: (key: string) => {
				entries.delete(key);
			},
			getAllKeys: () => [...entries.keys()],
		};
	},
}));

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

const { browseGenresSectionVisible, searchEmptyMessage, sidebarWindow } = await import("../src/common/features/browse/search-hooks");
const { t } = await import("@/common/i18n/messages");

describe("sidebarWindow", () => {
	test("only the first visibleCount items are shown", () => {
		expect(sidebarWindow(["a", "b", "c"], 2)).toEqual(["a", "b"]);
	});

	test("a count past the end shows everything", () => {
		expect(sidebarWindow(["a", "b"], 24)).toEqual(["a", "b"]);
	});

	test("an empty section stays empty", () => {
		expect(sidebarWindow([], 24)).toEqual([]);
	});

	test("a zero count shows nothing", () => {
		expect(sidebarWindow(["a"], 0)).toEqual([]);
	});
});

describe("searchEmptyMessage", () => {
	test("stays an empty prompt while the query is too short", () => {
		expect(searchEmptyMessage({ hasQuery: false, loading: false, failed: false, hasCollectionMatches: false })).toBe(t().searchHint());
	});

	test("prefers loading and error states over the empty copy", () => {
		expect(searchEmptyMessage({ hasQuery: true, loading: true, failed: false, hasCollectionMatches: true })).toBe(t().loadingGeneric());
		expect(searchEmptyMessage({ hasQuery: true, loading: false, failed: true, hasCollectionMatches: true })).toBe(t().errorGeneric());
	});

	test("reports no results only when neither titles nor collections matched", () => {
		expect(searchEmptyMessage({ hasQuery: true, loading: false, failed: false, hasCollectionMatches: false })).toBe(t().searchNoResults());
	});

	test("points to matching collections instead of claiming no results", () => {
		const message = searchEmptyMessage({ hasQuery: true, loading: false, failed: false, hasCollectionMatches: true });
		expect(message).toBe(t().searchNoTitleResults());
		expect(message).not.toBe(t().searchNoResults());
	});
});

describe("browseGenresSectionVisible", () => {
	test("loaded genres show the section", () => {
		expect(browseGenresSectionVisible({ genreCount: 3, queryFailed: false })).toBe(true);
	});

	test("a failed genres query without data still shows the section, so its error and retry stand", () => {
		expect(browseGenresSectionVisible({ genreCount: 0, queryFailed: true })).toBe(true);
	});

	test("a failed refetch with loaded genres keeps the section next to the chips", () => {
		expect(browseGenresSectionVisible({ genreCount: 3, queryFailed: true })).toBe(true);
	});

	test("no genres and no failure leaves the section hidden", () => {
		expect(browseGenresSectionVisible({ genreCount: 0, queryFailed: false })).toBe(false);
	});
});
