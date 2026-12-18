const SHEET_LIST_MAX_HEIGHT = 420;
const LIST_WINDOW_FRACTION = 0.6;

/** A sheet list must fit inside the current window, which is short on phones in landscape. */
export function sheetListMaxHeight(windowHeight: number): number {
	if (!Number.isFinite(windowHeight) || windowHeight <= 0) return 0;
	return Math.min(SHEET_LIST_MAX_HEIGHT, Math.floor(windowHeight * LIST_WINDOW_FRACTION));
}
