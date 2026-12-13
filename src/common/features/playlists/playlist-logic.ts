/** The items ordered by their playlist `position`, without mutating the input. */
export function sortedPlaylistItems<TItem extends { position: number }>(items: readonly TItem[]): TItem[] {
	return items.toSorted((a, b) => a.position - b.position);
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
