import type { PaginatedResponse } from "@reelvault/sdk/common";

/** Pages are fetched 500 rows at a time for season/episode lists; 100 pages (50,000 rows) is far past any legal series, so this only stops a broken cursor. */
export const MAX_CURSOR_PAGES = 100;

/** Every row of a cursor-paged list; `nextCursor` is absent on the last page. */
export async function fetchCursorPages<T>(fetchPage: (cursor: string | undefined) => Promise<PaginatedResponse<T>>): Promise<T[]> {
	const rows: T[] = [];
	const seenCursors = new Set<string>();
	let cursor: string | undefined;
	for (let page = 0; ; page++) {
		if (page >= MAX_CURSOR_PAGES) {
			throw new Error(`fetchCursorPages: exceeded ${MAX_CURSOR_PAGES} pages while paging`);
		}
		const current = await fetchPage(cursor);
		rows.push(...current.data);
		const nextCursor = current.nextCursor;
		if (nextCursor === undefined) return rows;
		if (seenCursors.has(nextCursor)) {
			throw new Error(`fetchCursorPages: repeated cursor "${nextCursor}" while paging`);
		}
		seenCursors.add(nextCursor);
		cursor = nextCursor;
	}
}
