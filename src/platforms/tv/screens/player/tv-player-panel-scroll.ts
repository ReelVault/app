/**
 * Offset of option `index` for the scrollToIndex fallback: the list's top padding plus every
 * preceding row. The average item length is a row height; the container gap between rows sits
 * outside it, so the gap is added per preceding row.
 */
export function panelScrollOffset(index: number, averageItemLength: number, gap: number, paddingTop: number): number {
	const rowLength = Number.isFinite(averageItemLength) && averageItemLength > 0 ? averageItemLength : 0;
	return paddingTop + index * (rowLength + gap);
}
