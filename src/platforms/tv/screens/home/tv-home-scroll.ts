/**
 * Offset of shelf `index` for the scrollToIndex fallback: the hero section plus every preceding
 * shelf. A measured height is a layout height, so the row gap after it is added; an unmeasured
 * shelf falls back to the list's average item length, which already includes the gap.
 */
export function shelfScrollOffset(
	index: number,
	measuredHeights: ReadonlyArray<number | undefined>,
	averageItemLength: number,
	heroSectionHeight: number,
	shelfGap: number,
): number {
	const fallback = Number.isFinite(averageItemLength) && averageItemLength > 0 ? averageItemLength : 0;
	let offset = heroSectionHeight;
	for (let i = 0; i < index; i += 1) {
		const measured = measuredHeights[i];
		offset += measured === undefined ? fallback : measured + shelfGap;
	}
	return offset;
}
