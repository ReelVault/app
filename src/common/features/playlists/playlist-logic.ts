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
