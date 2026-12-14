import { describe, expect, mock, test } from "bun:test";
import sdkPackageJson from "@reelvault/sdk/package.json";
import type { PersistedQuery } from "@tanstack/query-persist-client-core";
import { QueryClient } from "@tanstack/react-query";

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
		clearAll: () => {
			kvEntries.clear();
		},
	}),
}));

const { QUERY_CACHE_BUSTER, hasSavedLibrary, queryPersister, serializePersistedQuery } = await import(
	"@/common/api/queries/query-persister"
);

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

describe("QUERY_CACHE_BUSTER", () => {
	test("is tied to the installed SDK version", () => {
		expect(QUERY_CACHE_BUSTER.startsWith(`${sdkPackageJson.version}:`)).toBe(true);
	});
});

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

	test("persists only the first two pages of the watchlist without mutating the input", () => {
		const pages = [entries(36), entries(36), entries(36)];
		const query = persistedQuery(["watchlist"], { pages, pageParams: [1, 2, 3] });

		const restored = roundTrip(query);
		const data = restored.state.data as { pages: unknown[]; pageParams: number[] };

		expect(data.pages).toEqual(pages.slice(0, 2));
		expect(data.pageParams).toEqual([1, 2]);
		expect(pages).toHaveLength(3);
	});

	test("leaves plain array roots unchanged however long they are", () => {
		const libraries = persistedQuery(["libraries"], entries(250));
		const details = persistedQuery(["details", "m-1"], { id: "m-1", title: "Kept" });

		expect(serializePersistedQuery(libraries)).toBe(JSON.stringify(libraries));
		expect(roundTrip(libraries)).toEqual(libraries);
		expect(roundTrip(details)).toEqual(details);
	});
});

describe("hasSavedLibrary", () => {
	test("sees a write still waiting for its flush", async () => {
		const client = new QueryClient();
		await client.query({ queryKey: ["libraries"], queryFn: () => entries(3) });
		const query = client.getQueryCache().find({ queryKey: ["libraries"] });
		if (query === undefined) throw new Error("expected the libraries query in the cache");

		// Nothing saved yet; this also pins the cached false the pending write must bypass.
		expect(hasSavedLibrary()).toBe(false);
		await queryPersister.persistQuery(query);
		expect(kvEntries.size).toBe(0);
		expect(hasSavedLibrary()).toBe(true);

		await new Promise<void>((resolve) => {
			setTimeout(resolve, 60);
		});
		expect(kvEntries.size).toBeGreaterThan(0);
		expect(hasSavedLibrary()).toBe(true);
	});
});
