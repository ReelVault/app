import sdkPackageJson from "@reelvault/sdk/package.json";
import { type AsyncStorage, experimental_createQueryPersister, type PersistedQuery } from "@tanstack/query-persist-client-core";
import { queryCacheMmkv } from "../local-kv";

const PERSISTED_QUERY_ROOTS: ReadonlySet<unknown> = new Set(["discover", "continue-watching", "libraries", "watchlist", "collections"]);
const MAX_PERSISTED_PAGES = 2;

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
	return JSON.stringify(persistedQuery);
}

let cachedHasSavedLibrary: boolean | undefined;

function invalidateSavedLibrary(): void {
	cachedHasSavedLibrary = undefined;
}

/**
 * A fetch persists its query synchronously today; several queries settling in the same frame (home does
 * that on every start) each pay a JSON write. Writes are coalesced into one flush so the frame that
 * resolves them is not charged per query. Reads see the pending value, and a crash can only lose the
 * last few milliseconds of a cache that is rebuilt by the next fetch.
 */
const PENDING_FLUSH_MS = 50;
const pendingWrites = new Map<string, string>();
let flushScheduled = false;

function flushWrites(): void {
	flushScheduled = false;
	if (pendingWrites.size === 0) return;
	const writes = [...pendingWrites];
	pendingWrites.clear();
	for (const [key, value] of writes) queryCacheMmkv.set(key, value);
	invalidateSavedLibrary();
}

function scheduleWrite(): void {
	if (flushScheduled) return;
	flushScheduled = true;
	setTimeout(flushWrites, PENDING_FLUSH_MS);
}

const storage: AsyncStorage = {
	getItem: (key) => pendingWrites.get(key) ?? queryCacheMmkv.getString(key) ?? null,
	setItem: (key, value) => {
		pendingWrites.set(key, value);
		scheduleWrite();
	},
	removeItem: (key) => {
		pendingWrites.delete(key);
		queryCacheMmkv.remove(key);
		invalidateSavedLibrary();
	},
	entries: () => {
		const merged = new Map<string, string>();
		for (const key of queryCacheMmkv.getAllKeys()) merged.set(key, queryCacheMmkv.getString(key) ?? "");
		for (const [key, value] of pendingWrites) merged.set(key, value);
		return [...merged.entries()];
	},
};

export function hasSavedLibrary(): boolean {
	// A write still waiting for its flush is already saved as far as readers are concerned; answering
	// from the cache there would also pin a stale false until the flush invalidates it.
	if (pendingWrites.size > 0) return true;
	cachedHasSavedLibrary ??= queryCacheMmkv.getAllKeys().length > 0;
	return cachedHasSavedLibrary;
}

export function clearPersistedQueries(): void {
	pendingWrites.clear();
	queryCacheMmkv.clearAll();
	invalidateSavedLibrary();
}

// Entries saved under another buster are discarded on restore. The SDK version moves the
// buster whenever a contract change reshapes persisted data; bump SHAPE_VERSION for a
// persisted-shape change made on the app side only.
const PERSISTED_SHAPE_VERSION = 1;
export const QUERY_CACHE_BUSTER = `${sdkPackageJson.version}:${PERSISTED_SHAPE_VERSION}`;

export const queryPersister = experimental_createQueryPersister({
	storage,
	serialize: serializePersistedQuery,
	prefix: "reelvault-query",
	buster: QUERY_CACHE_BUSTER,
	refetchOnRestore: true,
	filters: {
		predicate: (query) => {
			const root = query.queryKey[0];
			if (!PERSISTED_QUERY_ROOTS.has(root)) return false;
			return root !== "collections" || query.queryKey.length === 1;
		},
	},
});
