import { staleErrorVisible } from "@/common/lib/stale-error";

/** The page counters the paging loop reads; the full page envelope rides along untouched in callers. */
export interface PlaylistItemPage<TItem> {
	data: readonly TItem[];
	page: number;
	total: number | null;
	hasMore: boolean;
}

/**
 * Every item of a playlist, page by page in the server's order (the server owns
 * the ordering; items carry the requested card fields). The loop ends on the
 * last page, on an empty page, or once the visible total is collected, so a
 * stuck `hasMore` cannot page forever; a page echo that does not match the
 * request rejects instead of silently duplicating rows.
 *
 * Items are deduped by id (first occurrence wins, matching the website): an
 * item added or removed while paging shifts an offset page onto a row already
 * read, and the merged list must keep the one-id-once invariant a reorder
 * depends on. When the merged unique count differs from the first page's
 * total, the list changed under the paging loop and the read rejects instead
 * of presenting a partial or shifted list as complete.
 */
export async function fetchAllPlaylistPages<TItem extends { id: string }>(
	fetchPage: (page: number) => Promise<PlaylistItemPage<TItem>>,
): Promise<TItem[]> {
	const items: TItem[] = [];
	const seen = new Set<string>();
	let firstTotal: number | null = null;
	for (let page = 1; ; page++) {
		const current = await fetchPage(page);
		if (page === 1) firstTotal = current.total;
		for (const item of current.data) {
			if (seen.has(item.id)) continue;
			seen.add(item.id);
			items.push(item);
		}
		if (current.data.length === 0 || !current.hasMore) break;
		if (current.total !== null && items.length >= current.total) break;
		if (current.page !== page) {
			throw new Error(`fetchAllPlaylistPages: asked for page ${page}, received page ${current.page}`);
		}
	}
	if (firstTotal !== null && items.length !== firstTotal) {
		throw new Error("Playlist items changed while paging");
	}
	return items;
}

/**
 * Which button of the add-to-playlist sheet takes focus when the playlist list failed: the retry,
 * never cancel, so focus does not land on abandoning the sheet next to the error it should fix.
 */
export function playlistListErrorFocus(queryFailed: boolean): "retry" | "cancel" {
	return queryFailed ? "retry" : "cancel";
}

interface PlaylistDetailFailureInput {
	playlistFailed: boolean;
	hasPlaylist: boolean;
	itemsFailed: boolean;
	itemCount: number;
}

/**
 * Whether the playlist detail shows its full error state (`failed`: neither
 * half has data to show) or only a stale-data banner next to the loaded half
 * (`staleError`). The two queries fail independently, so either one can fail
 * while the other half's data stays on screen.
 */
export function playlistDetailFailure({ playlistFailed, hasPlaylist, itemsFailed, itemCount }: PlaylistDetailFailureInput): {
	failed: boolean;
	staleError: boolean;
} {
	const failed = (playlistFailed && !hasPlaylist && itemCount === 0) || (itemsFailed && itemCount === 0);
	const staleError =
		!failed &&
		(staleErrorVisible({ queryFailed: playlistFailed, hasData: hasPlaylist || itemCount > 0 }) ||
			staleErrorVisible({ queryFailed: itemsFailed, hasData: itemCount > 0 }));
	return { failed, staleError };
}

/** The item ids with `itemId` swapped one step toward `direction`, or undefined when it cannot move that way. */
export function movedPlaylistItemIds(itemIds: readonly string[], itemId: string, direction: -1 | 1): string[] | undefined {
	const index = itemIds.indexOf(itemId);
	const target = index + direction;
	if (index === -1 || target < 0 || target >= itemIds.length) return undefined;
	const moved = [...itemIds];
	moved[index] = itemIds[target];
	moved[target] = itemId;
	return moved;
}
