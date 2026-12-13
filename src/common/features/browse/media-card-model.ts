import type { MediaCardItem } from "@/common/lib/media-images";

export interface MediaCardModel extends MediaCardItem {
	isCurrent?: boolean;
	progressPercent?: number;
	/** Server rank (Top 10 shelf); when set, cards draw it as a badge instead of the new-content call-out. */
	rank?: number;
}
