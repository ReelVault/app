import type { ContinueWatchingItem } from "@reelvault/sdk/common";
import type { useDiscover } from "@/common/features/browse/hooks";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import {
	continueWatchingHeroMeta,
	type HomeHeroMeta,
	type HomeMetadataSource,
	type HomeShelfKey,
	homeShelfDescriptors,
	metadataHeroMeta,
} from "@/common/features/home/home-model";
import { type MediaCardLike, resolveImageUrl, toCardItem } from "@/common/lib/media-images";
import type { TvCardShape } from "@/platforms/tv/ui/tv-card";

type DiscoverData = NonNullable<ReturnType<typeof useDiscover>["data"]>;

export type HomeHeroItem = HomeHeroMeta;

interface HomeEntry {
	card: MediaCardModel;
	hero: HomeHeroItem;
}

export interface HomeShelf {
	key: HomeShelfKey;
	title: string;
	shape: TvCardShape;
	cards: readonly MediaCardModel[];
	entries: readonly HomeEntry[];
}

const HERO_IMAGE_WIDTH = 1920;
const CONTINUE_CARD_IMAGE_WIDTH = 600;

function buildMetadataEntry(serverUrl: string | undefined, item: HomeMetadataSource, eyebrow: string): HomeEntry {
	const card = toCardItem(serverUrl, item);
	return {
		card,
		hero: metadataHeroMeta(serverUrl, item, {
			eyebrow,
			backdropWidth: HERO_IMAGE_WIDTH,
			backdropFallback: "cardBackdrop",
			cardBackdropUrl: card.backdropUrl,
			yearMode: "yearOf",
		}),
	};
}

function buildContinueEntry(serverUrl: string | undefined, item: ContinueWatchingItem, eyebrow: string): HomeEntry {
	const cacheKey = item.backdropUpdatedAt ?? undefined;
	const backdropOf = (width: number): string | undefined =>
		item.backdropId === null ? undefined : resolveImageUrl(serverUrl, item.backdropId, { width, cacheKey });
	return {
		card: {
			id: item.mediaFileId,
			title: item.metadata.title,
			type: item.metadata.type,
			backdropUrl: backdropOf(CONTINUE_CARD_IMAGE_WIDTH),
			progressPercent: item.progressPercent,
		},
		hero: continueWatchingHeroMeta(serverUrl, item, {
			eyebrow,
			backdropWidth: HERO_IMAGE_WIDTH,
			includeEpisodeTitle: false,
			fallbackToTypeLabel: true,
			backdropCacheKey: true,
		}),
	};
}

function buildShelf(key: HomeShelfKey, title: string, shape: TvCardShape, entries: readonly HomeEntry[]): HomeShelf | undefined {
	if (entries.length === 0) return undefined;
	return { key, title, shape, cards: entries.map((entry) => entry.card), entries };
}

export function buildHomeShelves(
	serverUrl: string | undefined,
	discover: DiscoverData | undefined,
	continueItems: readonly ContinueWatchingItem[],
	popularItems: readonly MediaCardLike[],
): HomeShelf[] {
	const descriptors = homeShelfDescriptors(
		{
			continueItems,
			recentlyAddedMovies: discover?.recentlyAddedMovies ?? [],
			recentlyAddedShows: discover?.recentlyAddedShows ?? [],
			recommendations: discover?.recommendations ?? [],
			popularItems,
		},
		{ order: ["continue", "recentMovies", "recentShows", "recommended", "popular"] },
	);
	return descriptors.flatMap((descriptor) => {
		if (descriptor.key === "continue") {
			const shelf = buildShelf(
				descriptor.key,
				descriptor.title,
				"landscape",
				descriptor.items.map((item) => buildContinueEntry(serverUrl, item, descriptor.eyebrow)),
			);
			return shelf === undefined ? [] : [shelf];
		}
		const shelf = buildShelf(
			descriptor.key,
			descriptor.title,
			"poster",
			descriptor.items.map((item) => buildMetadataEntry(serverUrl, item, descriptor.eyebrow)),
		);
		return shelf === undefined ? [] : [shelf];
	});
}

export function pickInitialHero(shelves: readonly HomeShelf[]): HomeHeroItem | undefined {
	const preferred = shelves.find((shelf) => shelf.key === "recommended")?.entries.at(0);
	return (preferred ?? shelves.at(0)?.entries.at(0))?.hero;
}
