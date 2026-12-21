import { CreatePlaylistRequestSchema } from "@reelvault/sdk/common";

import { staleErrorVisible } from "@/common/lib/stale-error";

export const PLAYLIST_NAME_MAX_LENGTH = CreatePlaylistRequestSchema.properties.name.maxLength ?? 200;

export function canSavePlaylistName(name: string): boolean {
	const trimmed = name.trim();
	return trimmed.length > 0 && trimmed.length <= PLAYLIST_NAME_MAX_LENGTH;
}

/** The page counters the paging loop reads; the full page envelope rides along untouched in callers. */
export interface PlaylistItemPage<TItem> {
	data: readonly TItem[];
	page: number;
	total: number | null;
	hasMore: boolean;
	totalPages?: number | undefined;
}

/**
 * Every item of a playlist, page by page in the server's order (the server owns
 * the ordering; items carry the requested card fields). The loop ends on the
 * last page, on an empty page, or once the visible total is collected, so a
 * stuck `hasMore` cannot page forever; a page echo that does not match the
 * request rejects instead of silently duplicating rows. When the first page
 * reports `totalPages`, the remaining pages are fetched in parallel and merged
 * in page order.
 *
 * Items are deduped by id (first occurrence wins, matching the website): an
 * item added or removed while paging shifts an offset page onto a row already
 * read, and the merged list must keep the one-id-once invariant a reorder
 * depends on. When the merged unique count differs from the first page's
 * total, the list changed under the paging loop and the read rejects instead
 * of presenting a partial or shifted list as complete.
 */
function assertPlaylistPage<TItem>(current: PlaylistItemPage<TItem>, page: number): void {
	if (current.page !== page) {
		throw new Error(`fetchAllPlaylistPages: asked for page ${page}, received page ${current.page}`);
	}
}

export async function fetchAllPlaylistPages<TItem extends { id: string }>(
	fetchPage: (page: number) => Promise<PlaylistItemPage<TItem>>,
): Promise<TItem[]> {
	const items: TItem[] = [];
	const seen = new Set<string>();
	const append = (current: PlaylistItemPage<TItem>): void => {
		for (const item of current.data) {
			if (seen.has(item.id)) continue;
			seen.add(item.id);
			items.push(item);
		}
	};
	const shouldStop = (current: PlaylistItemPage<TItem>): boolean =>
		current.data.length === 0 || !current.hasMore || (current.total !== null && items.length >= current.total);

	const first = await fetchPage(1);
	const firstTotal = first.total;
	assertPlaylistPage(first, 1);
	append(first);
	if (shouldStop(first)) {
		if (firstTotal !== null && items.length !== firstTotal) {
			throw new Error("Playlist items changed while paging");
		}
		return items;
	}

	const totalPages = first.totalPages;
	if (totalPages !== undefined && totalPages > 1) {
		const rest = await Promise.all(
			Array.from({ length: totalPages - 1 }, (_, index) => {
				const page = index + 2;
				return fetchPage(page).then((current) => {
					assertPlaylistPage(current, page);
					return current;
				});
			}),
		);
		for (const current of rest) append(current);
	} else {
		for (let page = 2; ; page++) {
			const current = await fetchPage(page);
			assertPlaylistPage(current, page);
			append(current);
			if (shouldStop(current)) break;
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
