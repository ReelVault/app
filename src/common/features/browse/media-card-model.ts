import type { MediaCardItem } from "@/common/lib/media-images";

export interface MediaCardModel extends MediaCardItem {
	isCurrent?: boolean;
	progressPercent?: number;
}
