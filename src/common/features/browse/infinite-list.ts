import { detach } from "@/common/lib/detach";

interface PageLoader {
	hasNextPage: boolean | undefined;
	isFetchingNextPage: boolean;
	fetchNextPage: () => Promise<unknown>;
}

/** Loads the next page once, with the guard every infinite list repeated by hand. */
export function loadNextPage(query: PageLoader): void {
	if (query.hasNextPage !== true || query.isFetchingNextPage) return;
	detach(query.fetchNextPage());
}

interface PageRefetcher {
	refetch: () => Promise<unknown>;
}

/**
 * Footer retry for a loaded list. A failed refetch leaves every loaded page stale, and a failed
 * next page was never appended — refetching the loaded pages closes both failures, while
 * loadNextPage would do nothing once every page is loaded and would only append a page
 * otherwise, leaving the stale first page unrefreshed.
 */
export function retryLoadedPages(query: PageRefetcher): void {
	detach(query.refetch());
}

// TanStack replaces the pages array on append (never mutates it), so identity implies same rows.
const flattenedPagesCache = new WeakMap<object, unknown[]>();

function isCachedRows<T>(rows: unknown[] | undefined): rows is T[] {
	return rows !== undefined;
}

interface ListQueryData<Row> {
	pages: ReadonlyArray<{ data: readonly Row[] }> | undefined;
}

/** The first row with `id` among the list queries the predicate accepts; queries without data are skipped. */
export function findRowInListQueries<Row extends { id: string }>(
	entries: Iterable<readonly [readonly unknown[], ListQueryData<Row> | undefined]>,
	id: string,
	isListQueryKey: (queryKey: readonly unknown[]) => boolean,
): Row | undefined {
	for (const [queryKey, data] of entries) {
		if (!isListQueryKey(queryKey)) continue;
		const row = flattenPages(data?.pages).find((candidate) => candidate.id === id);
		if (row !== undefined) return row;
	}
	return undefined;
}

/** Flattens SDK pages that wrap their rows in `data`. */
export function flattenPages<T>(pages: ReadonlyArray<{ data: readonly T[] }> | undefined): T[] {
	if (pages === undefined) return [];
	const cached = flattenedPagesCache.get(pages);
	if (isCachedRows<T>(cached)) return cached;
	const rows: T[] = [];
	for (const page of pages) rows.push(...page.data);
	flattenedPagesCache.set(pages, rows);
	return rows;
}
