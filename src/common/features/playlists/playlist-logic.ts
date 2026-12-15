import { staleErrorVisible } from "@/common/lib/stale-error";

/** The items ordered by their playlist `position`, without mutating the input. */
export function sortedPlaylistItems<TItem extends { position: number }>(items: readonly TItem[]): TItem[] {
	return items.toSorted((a, b) => a.position - b.position);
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
