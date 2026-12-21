import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { HomeShelfSources } from "@/common/features/home/home-model";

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

await mock.module("expo-constants", () => ({
	default: { expoConfig: { extra: {} } },
}));

const { anyHomeShelfFailed, homeHasShelfContent, metadataActionsQuery } = await import("@/common/features/home/home-model");

const EMPTY_SOURCES: HomeShelfSources = {
	continueItems: [],
	recentlyAddedMovies: [],
	recentlyAddedShows: [],
	recommendations: [],
	popularItems: [],
	trendingItems: [],
	top10Items: [],
};
const METADATA = { id: "m1", title: "Title", type: "movie" } as const;
const CONTINUE_ITEM = {
	mediaFileId: "f1",
	metadata: METADATA,
	backdropId: null,
	backdropUpdatedAt: null,
	episode: null,
	position: 0,
	duration: 1,
	progressPercent: 0,
	pinned: false,
} as const;

function withShelf(sources: Partial<HomeShelfSources>): HomeShelfSources {
	return { ...EMPTY_SOURCES, ...sources };
}

describe("homeHasShelfContent", () => {
	test("no shelf items means empty", () => {
		expect(homeHasShelfContent(EMPTY_SOURCES)).toBe(false);
	});

	test("every shelf, including popular, keeps the home content gate open", () => {
		expect(homeHasShelfContent(withShelf({ continueItems: [CONTINUE_ITEM] }))).toBe(true);
		expect(homeHasShelfContent(withShelf({ recentlyAddedMovies: [METADATA] }))).toBe(true);
		expect(homeHasShelfContent(withShelf({ recentlyAddedShows: [METADATA] }))).toBe(true);
		expect(homeHasShelfContent(withShelf({ recommendations: [METADATA] }))).toBe(true);
		expect(homeHasShelfContent(withShelf({ popularItems: [METADATA] }))).toBe(true);
		expect(homeHasShelfContent(withShelf({ trendingItems: [METADATA] }))).toBe(true);
		expect(homeHasShelfContent(withShelf({ top10Items: [{ rank: 1, metadata: METADATA }] }))).toBe(true);
	});

	test("the phone home empty gate reads the same shelf sources as the rails", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/platforms/phone/screens/(main)/home.tsx"), "utf8").replace(/\s+/g, "");
		expect(source).toContain("constempty=!(loading||homeHasShelfContent(shelfSources));");
		expect(source).toContain("<HomeRailssources={shelfSources}");
	});

	test("the phone home loading gate waits for popular so its shelf cannot flash empty", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/platforms/phone/screens/(main)/home.tsx"), "utf8").replace(/\s+/g, "");
		expect(source).toContain("constloading=discover.isLoading||popular.isLoading||");
	});
});

describe("anyHomeShelfFailed", () => {
	test("no failed shelf is healthy", () => {
		expect(anyHomeShelfFailed([false, false, false])).toBe(false);
		expect(anyHomeShelfFailed([])).toBe(false);
	});

	test("any single failed shelf fails the aggregate, wherever it sits", () => {
		expect(anyHomeShelfFailed([true, false, false])).toBe(true);
		expect(anyHomeShelfFailed([false, true, false])).toBe(true);
		expect(anyHomeShelfFailed([false, false, true])).toBe(true);
	});
});

describe("metadataActionsQuery", () => {
	test("projects the title core to its id and asks only for the actions fragment", () => {
		expect(metadataActionsQuery()).toEqual({ fields: "id", include: ["actions"] });
	});
});
