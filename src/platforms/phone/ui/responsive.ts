/** Android treats a smallest width of 600dp as a tablet; iPad's shortest side is 744pt or more. */
export const TABLET_MIN_SHORTEST_SIDE = 600;

export function isTabletWindow(width: number, height: number): boolean {
	const shortest = Math.min(width, height);
	return Number.isFinite(shortest) && shortest >= TABLET_MIN_SHORTEST_SIDE;
}

/** Column count for a phone grid that widens on tablets while keeping the same card pitch. */
export function responsiveColumns(width: number, height: number, phoneColumns: number, tabletColumns: number): number {
	return isTabletWindow(width, height) ? tabletColumns : phoneColumns;
}
