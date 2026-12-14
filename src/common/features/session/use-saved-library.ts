import { useSyncExternalStore } from "react";
import { queryClient } from "@/common/api/queries/query-client";

/** First key segments of the library queries that can render from cache while degraded. */
const SAVED_LIBRARY_PREFIXES = new Set(["discover", "continue-watching", "libraries", "watchlist", "collections"]);

/** Reactive: reads the live query cache on every cache event instead of a cached boolean. */
export function hasSavedLibraryData(): boolean {
	return (
		queryClient
			.getQueryCache()
			.findAll({ predicate: (query) => query.state.data !== undefined && SAVED_LIBRARY_PREFIXES.has(String(query.queryKey[0])) }).length > 0
	);
}

function subscribe(callback: () => void): () => void {
	return queryClient.getQueryCache().subscribe(callback);
}

export function useHasSavedLibrary(): boolean {
	return useSyncExternalStore(subscribe, hasSavedLibraryData, hasSavedLibraryData);
}
