import { type AsyncStorage, experimental_createQueryPersister } from "@tanstack/query-persist-client-core";
import { queryCacheMmkv } from "../local-kv";

const PERSISTED_QUERY_ROOTS: ReadonlySet<unknown> = new Set(["discover", "continue-watching", "libraries", "watchlist", "collections"]);

const storage: AsyncStorage = {
	getItem: (key) => queryCacheMmkv.getString(key) ?? null,
	setItem: (key, value) => {
		queryCacheMmkv.set(key, value);
	},
	removeItem: (key) => {
		queryCacheMmkv.remove(key);
	},
	entries: () => queryCacheMmkv.getAllKeys().map((key) => [key, queryCacheMmkv.getString(key) ?? ""]),
};

export function hasSavedLibrary(): boolean {
	return queryCacheMmkv.getAllKeys().length > 0;
}

export const queryPersister = experimental_createQueryPersister({
	storage,
	prefix: "reelvault-query",
	refetchOnRestore: true,
	filters: {
		predicate: (query) => PERSISTED_QUERY_ROOTS.has(query.queryKey[0]),
	},
});
