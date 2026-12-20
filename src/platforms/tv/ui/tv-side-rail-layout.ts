import { tvMetrics, tvSize } from "./tokens";

export const RAIL_INSET = tvSize(8);
export const RAIL_ITEM_WIDTH = tvMetrics.railWidth - RAIL_INSET * 2;
export const RAIL_LABEL_GAP = tvSize(12);
export const RAIL_LABEL_END = tvSize(16);

/** Width of the expanded rail from the widest rendered label's measured layout width. */
export function railExpandedWidth(longestLabelWidth: number): number {
	const labelWidth = Number.isFinite(longestLabelWidth) && longestLabelWidth > 0 ? Math.ceil(longestLabelWidth) : 0;
	return RAIL_INSET * 2 + RAIL_ITEM_WIDTH + RAIL_LABEL_GAP + labelWidth + RAIL_LABEL_END;
}
