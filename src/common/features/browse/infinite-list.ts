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

// TanStack replaces the pages array on append (never mutates it), so identity implies same rows.
const flattenedPagesCache = new WeakMap<object, unknown[]>();

function isCachedRows<T>(rows: unknown[] | undefined): rows is T[] {
	return rows !== undefined;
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
