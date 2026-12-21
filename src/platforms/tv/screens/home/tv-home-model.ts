import type { ContinueWatchingItem } from "@reelvault/sdk/common";

import type { useDiscover } from "@/common/features/browse/hooks";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import {
	continueWatchingHeroMeta,
	type HomeHeroMeta,
	type HomeMetadataSource,
	homeShelfDescriptors,
	type HomeShelfKey,
	metadataHeroMeta,
} from "@/common/features/home/home-model";
import { type MediaCardLike, resolveImageUrl, toCardItem } from "@/common/lib/media-images";
import type { TvCardShape } from "@/platforms/tv/ui/tv-card";

type DiscoverData = NonNullable<ReturnType<typeof useDiscover>["data"]>;

export type HomeHeroItem = HomeHeroMeta;

interface HomeEntry {
	card: MediaCardModel;
	buildHero: () => HomeHeroItem;
}

// Heroes are built only for the focused/opened entry, then memoized per entry.
const heroByEntry = new WeakMap<HomeEntry, HomeHeroItem>();

export function resolveEntryHero(entry: HomeEntry): HomeHeroItem {
	const cached = heroByEntry.get(entry);
	if (cached !== undefined) return cached;
	const hero = entry.buildHero();
	heroByEntry.set(entry, hero);
	return hero;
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

const WIDTH_PARAM = /([?&]width=)\d+/;

// The card backdrop is the same picked image at card width; only the width differs.
function withImageWidth(url: string | undefined, width: number): string | undefined {
	return url?.replace(WIDTH_PARAM, `$1${width}`);
}

function buildMetadataEntry(serverUrl: string | undefined, item: HomeMetadataSource, eyebrow: string, rank?: number): HomeEntry {
	const card = rank === undefined ? toCardItem(serverUrl, item) : { ...toCardItem(serverUrl, item), rank };
	return {
		card,
		buildHero: () =>
			metadataHeroMeta(serverUrl, item, {
				eyebrow,
				backdropWidth: HERO_IMAGE_WIDTH,
				backdropFallback: "cardBackdrop",
				cardBackdropUrl: withImageWidth(card.backdropUrl, HERO_IMAGE_WIDTH),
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
		buildHero: () =>
			continueWatchingHeroMeta(serverUrl, item, {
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
			trendingItems: discover?.trending ?? [],
			top10Items: (discover?.top10 ?? []).map((item) => ({ rank: item.rank, metadata: item.metadata })),
		},
		{ order: ["continue", "popular", "recommended", "trending", "top10", "recentMovies", "recentShows"] },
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
		if (descriptor.key === "top10") {
			const shelf = buildShelf(
				descriptor.key,
				descriptor.title,
				"poster",
				descriptor.items.map((item) => buildMetadataEntry(serverUrl, item.metadata, descriptor.eyebrow, item.rank)),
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

const FEATURED_SLIDES = 5;

/** The hero's slides: the top recommendations, else the trending titles, else whatever the first shelf holds. */
export function featuredHeroes(shelves: readonly HomeShelf[]): HomeHeroItem[] {
	const source = shelves.find((shelf) => shelf.key === "recommended") ?? shelves.find((shelf) => shelf.key === "trending") ?? shelves.at(0);
	return (source?.entries ?? []).slice(0, FEATURED_SLIDES).map((entry) => resolveEntryHero(entry));
}

export type HeroWatchlistAction = "toggle" | "retry" | "disabled";

interface HeroWatchlistActionInput {
	queryFailed: boolean;
	hasState: boolean;
	togglePending: boolean;
}

/**
 * A failed state read turns the watchlist pill into a retry instead of leaving it disabled and
 * unfocusable for the whole slide; while the state is still loading (or a toggle is running) the
 * pill stays disabled, and only a loaded state offers the toggle itself.
 */
export function heroWatchlistAction({ queryFailed, hasState, togglePending }: HeroWatchlistActionInput): HeroWatchlistAction {
	if (queryFailed) return "retry";
	if (!hasState || togglePending) return "disabled";
	return "toggle";
}
