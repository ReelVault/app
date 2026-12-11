import { type MediaCardLike, toCardItem as toMediaCardItem } from "@/common/lib/media-images";

export interface TvGridItem {
	id: string;
	title: string;
	subtitle?: string;
	imageUrl?: string;
	progressPercent?: number;
}

export function metadataGridItem(serverUrl: string | undefined, metadata: MediaCardLike): TvGridItem {
	const card = toMediaCardItem(serverUrl, metadata);
	return {
		id: card.id,
		title: card.title,
		imageUrl: card.posterUrl,
		subtitle: card.releaseDate ? card.releaseDate.slice(0, 4) : undefined,
	};
}
