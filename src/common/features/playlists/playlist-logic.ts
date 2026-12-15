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
 */
export async function fetchAllPlaylistPages<TItem>(fetchPage: (page: number) => Promise<PlaylistItemPage<TItem>>): Promise<TItem[]> {
	const items: TItem[] = [];
	for (let page = 1; ; page++) {
		const current = await fetchPage(page);
		items.push(...current.data);
		if (current.data.length === 0 || !current.hasMore) return items;
		if (current.total !== null && items.length >= current.total) return items;
		if (current.page !== page) {
			throw new Error(`fetchAllPlaylistPages: asked for page ${page}, received page ${current.page}`);
		}
	}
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
