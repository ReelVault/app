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

const { selectedGenreLabel } = await import("@/common/features/browse/library-hooks");

const genres = [
	{ id: "drama", name: "Drama" },
	{ id: "comedy", name: "Comedy" },
];

describe("selectedGenreLabel", () => {
	test("the loaded list names the active genre", () => {
		expect(selectedGenreLabel(genres, "comedy", undefined)).toBe("Comedy");
	});

	test("a failed genres reload keeps the name captured at pick time", () => {
		expect(selectedGenreLabel([], "comedy", "Comedy")).toBe("Comedy");
	});

	test("the loaded list wins over a stale captured name", () => {
		expect(selectedGenreLabel(genres, "drama", "Comedy")).toBe("Drama");
	});

	test("no active genre has no label", () => {
		expect(selectedGenreLabel(genres, undefined, "Comedy")).toBeUndefined();
	});
});
