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

const { GENRE_SORTS, nextGenreSort, sortLabel } = await import("@/common/features/browse/genre-hooks");

describe("genre sorts", () => {
	test("the sort list is newest first, then title", () => {
		expect(GENRE_SORTS).toEqual(["createdAt", "sortTitle"]);
	});

	test("toggling alternates between the two sorts", () => {
		expect(nextGenreSort("createdAt")).toBe("sortTitle");
		expect(nextGenreSort("sortTitle")).toBe("createdAt");
		expect(nextGenreSort(nextGenreSort("createdAt"))).toBe("createdAt");
	});

	test("labels name the active sort", () => {
		expect(sortLabel("createdAt")).toBe("Newest");
		expect(sortLabel("sortTitle")).toBe("Title");
	});
});
