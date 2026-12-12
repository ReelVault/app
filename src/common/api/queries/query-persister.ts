import { type AsyncStorage, experimental_createQueryPersister, type PersistedQuery } from "@tanstack/query-persist-client-core";
import { queryCacheMmkv } from "../local-kv";

const PERSISTED_QUERY_ROOTS: ReadonlySet<unknown> = new Set(["discover", "continue-watching", "libraries", "watchlist", "collections"]);
const MAX_PERSISTED_PAGES = 2;
const MAX_PERSISTED_WATCHLIST_ENTRIES = 200;

function isInfiniteData(data: unknown): data is { pages: unknown[]; pageParams: unknown[] } {
	return (
		typeof data === "object" &&
		data !== null &&
		"pages" in data &&
		"pageParams" in data &&
		Array.isArray(data.pages) &&
		Array.isArray(data.pageParams)
	);
}

export function serializePersistedQuery(persistedQuery: PersistedQuery): string {
	const { data } = persistedQuery.state;
	if (isInfiniteData(data)) {
		return JSON.stringify({
			...persistedQuery,
			state: {
				...persistedQuery.state,
				data: {
					...data,
					pages: data.pages.slice(0, MAX_PERSISTED_PAGES),
					pageParams: data.pageParams.slice(0, MAX_PERSISTED_PAGES),
				},
			},
		});
	}
	// Watchlist data is a plain newest-first metadata array refetched on restore, so only its head needs persisting.
	if (persistedQuery.queryKey[0] === "watchlist" && Array.isArray(data) && data.length > MAX_PERSISTED_WATCHLIST_ENTRIES) {
		return JSON.stringify({
			...persistedQuery,
			state: {
				...persistedQuery.state,
				data: data.slice(0, MAX_PERSISTED_WATCHLIST_ENTRIES),
			},
		});
	}
	return JSON.stringify(persistedQuery);
}

let cachedHasSavedLibrary: boolean | undefined;

function invalidateSavedLibrary(): void {
	cachedHasSavedLibrary = undefined;
}

const storage: AsyncStorage = {
	getItem: (key) => queryCacheMmkv.getString(key) ?? null,
	setItem: (key, value) => {
		queryCacheMmkv.set(key, value);
		invalidateSavedLibrary();
	},
	removeItem: (key) => {
		queryCacheMmkv.remove(key);
		invalidateSavedLibrary();
	},
	entries: () => queryCacheMmkv.getAllKeys().map((key) => [key, queryCacheMmkv.getString(key) ?? ""]),
};

export function hasSavedLibrary(): boolean {
	cachedHasSavedLibrary ??= queryCacheMmkv.getAllKeys().length > 0;
	return cachedHasSavedLibrary;
}

export const queryPersister = experimental_createQueryPersister({
	storage,
	serialize: serializePersistedQuery,
	prefix: "reelvault-query",
	refetchOnRestore: true,
	filters: {
		predicate: (query) => {
			const root = query.queryKey[0];
			if (!PERSISTED_QUERY_ROOTS.has(root)) return false;
			return root !== "collections" || query.queryKey.length === 1;
		},
	},
});
