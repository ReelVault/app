import { type MediaCardLike, toCardItem as toMediaCardItem } from "@/common/lib/media-images";

/** Index of the first item the remote can land on; -1 when every item is disabled. */
export function firstEnabledIndex(items: readonly TvGridItem[]): number {
	return items.findIndex((item) => item.disabled !== true);
}

export interface TvGridItem {
	id: string;
	title: string;
	subtitle?: string;
	imageUrl?: string;
	progressPercent?: number;
	newContent?: "title" | "episodes" | null;
	disabled?: boolean;
}

// Row objects keep identity across appends/renders; serverUrl is the only other input.
const gridItemCache = new WeakMap<MediaCardLike, Map<string | undefined, TvGridItem>>();

export function metadataGridItem(serverUrl: string | undefined, metadata: MediaCardLike): TvGridItem {
	const byServerUrl = gridItemCache.get(metadata);
	const cached = byServerUrl?.get(serverUrl);
	if (cached) return cached;
	const card = toMediaCardItem(serverUrl, metadata);
	const item: TvGridItem = {
		id: card.id,
		title: card.title,
		imageUrl: card.posterUrl,
		subtitle: card.releaseDate ? card.releaseDate.slice(0, 4) : undefined,
		newContent: card.newContent,
	};
	if (byServerUrl) byServerUrl.set(serverUrl, item);
	else gridItemCache.set(metadata, new Map([[serverUrl, item]]));
	return item;
}
