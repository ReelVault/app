import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { currentQueryClient } from "@/common/api/queries/query-client";
import { IDENTITY_PREFIX_LENGTH } from "@/common/api/queries/query-keys";

/** Segments after the identity root of the library queries that can render from cache while degraded. */
const SAVED_LIBRARY_PREFIXES = new Set(["discover", "continue-watching", "libraries", "watchlist", "collections"]);

export function hasSavedLibraryData(client: QueryClient = currentQueryClient()): boolean {
	return (
		client.getQueryCache().findAll({
			predicate: (query) => query.state.data !== undefined && SAVED_LIBRARY_PREFIXES.has(String(query.queryKey[IDENTITY_PREFIX_LENGTH])),
		}).length > 0
	);
}

/** Reactive: reads the live query cache of the active identity on every cache event instead of a cached boolean. */
export function useHasSavedLibrary(): boolean {
	// Callers re-render on identity transitions (they subscribe to the session
	// store), so a new client here recreates the cache subscription below.
	const client = currentQueryClient();
	const subscribe = useCallback((callback: () => void) => client.getQueryCache().subscribe(callback), [client]);
	const getSnapshot = useCallback(() => hasSavedLibraryData(client), [client]);
	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
