import { describe, expect, mock, test } from "bun:test";
import type { PersistedQuery } from "@tanstack/query-persist-client-core";

const kvEntries = new Map<string, string>();

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => ({
		getString: (key: string) => kvEntries.get(key),
		set: (key: string, value: string) => {
			kvEntries.set(key, value);
		},
		remove: (key: string) => {
			kvEntries.delete(key);
		},
		getAllKeys: () => [...kvEntries.keys()],
	}),
}));

const { serializePersistedQuery } = await import("@/common/api/queries/query-persister");

function persistedQuery(queryKey: string[], data: unknown): PersistedQuery {
	return {
		buster: "test-buster",
		queryHash: JSON.stringify(queryKey),
		queryKey,
		state: {
			data,
			dataUpdateCount: 1,
			dataUpdatedAt: 1000,
			error: null,
			errorUpdateCount: 0,
			errorUpdatedAt: 0,
			fetchFailureCount: 0,
			fetchFailureReason: null,
			fetchMeta: null,
			isInvalidated: false,
			status: "success",
			fetchStatus: "idle",
		},
	};
}

function roundTrip(query: PersistedQuery): PersistedQuery {
	return JSON.parse(serializePersistedQuery(query)) as PersistedQuery;
}

function entries(count: number): Array<{ id: string; title: string }> {
	return Array.from({ length: count }, (_, index) => ({ id: `m-${index}`, title: `Title ${index}` }));
}

describe("serializePersistedQuery", () => {
	test("truncates infinite data to 2 aligned pages", () => {
		const pages = [1, 2, 3, 4].map((page) => ({ page, data: [`item-${page}`], totalPages: 4 }));
		const query = persistedQuery(["collections"], { pages, pageParams: [1, 2, 3, 4] });

		const restored = roundTrip(query);
		const data = restored.state.data as { pages: typeof pages; pageParams: number[] };

		expect(Array.isArray(data.pages)).toBe(true);
		expect(data.pages).toEqual(pages.slice(0, 2));
		expect(data.pageParams).toEqual([1, 2]);
		expect(data.pages).toHaveLength(data.pageParams.length);
		expect(restored.queryKey).toEqual(["collections"]);
		expect(restored.buster).toBe("test-buster");
		expect(restored.state.status).toBe("success");
		expect(pages).toHaveLength(4);
	});

	test("caps a watchlist payload at the first 200 entries without mutating the input", () => {
		const data = entries(250);
		const query = persistedQuery(["watchlist"], data);

		const restored = roundTrip(query);
		const restoredData = restored.state.data as typeof data;

		expect(Array.isArray(restoredData)).toBe(true);
		expect(restoredData).toHaveLength(200);
		expect(restoredData[0]).toEqual(data[0]);
		expect(restoredData[199]).toEqual(data[199]);
		expect(restored.queryKey).toEqual(["watchlist"]);
		expect(data).toHaveLength(250);
	});

	test("keeps a watchlist payload at the cap unchanged", () => {
		const query = persistedQuery(["watchlist"], entries(200));

		expect(serializePersistedQuery(query)).toBe(JSON.stringify(query));
		expect(roundTrip(query)).toEqual(query);
	});

	test("leaves non-watchlist roots unchanged, even for arrays over the watchlist cap", () => {
		const libraries = persistedQuery(["libraries"], entries(250));
		const details = persistedQuery(["details", "m-1"], { id: "m-1", title: "Kept" });

		expect(serializePersistedQuery(libraries)).toBe(JSON.stringify(libraries));
		expect(roundTrip(libraries)).toEqual(libraries);
		expect(roundTrip(details)).toEqual(details);
	});
});
