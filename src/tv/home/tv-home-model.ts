import type { ContinueWatchingItem } from "@reelvault/sdk/common";
import type { MediaCardModel } from "@/components/browse/media-card";
import type { useDiscover } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { type MediaCardLike, pickImageUrl, resolveImageUrl, toCardItem } from "@/lib/media-images";
import type { TvCardShape } from "@/tv/ui/tv-card";

type DiscoverData = NonNullable<ReturnType<typeof useDiscover>["data"]>;

type HomeShelfKey = "continue" | "recentMovies" | "recentShows" | "recommended" | "popular";

export interface HomeHeroItem {
	metadataId: string;
	title: string;
	eyebrow: string;
	typeLabel: string;
	year: string | undefined;
	rating: number | undefined;
	overview: string | undefined;
	backdropUrl: string | undefined;
	playMediaFileId: string | undefined;
}

interface MediaCardWithOverview extends MediaCardLike {
	overview?: string | null;
}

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

function yearOf(releaseDate: string | null | undefined): string | undefined {
	if (releaseDate === undefined || releaseDate === null || releaseDate.length === 0) return undefined;
	return releaseDate.slice(0, 4);
}

function typeLabelOf(type: MediaCardModel["type"]): string {
	return type === "tv_show" ? t().metaSeries() : t().metaMovie();
}

function episodeLabelOf(item: ContinueWatchingItem): string | undefined {
	const episode = item.episode;
	if (episode === null) return undefined;
	return `S${episode.seasonNumber}:E${episode.episodeNumber}`;
}

function buildMetadataEntry(serverUrl: string | undefined, item: MediaCardWithOverview, eyebrow: string): HomeEntry {
	const card = toCardItem(serverUrl, item);
	return {
		card,
		hero: {
			metadataId: item.id,
			title: item.title,
			eyebrow,
			typeLabel: typeLabelOf(item.type),
			year: yearOf(item.releaseDate),
			rating: card.rating,
			overview: item.overview ?? undefined,
			backdropUrl: pickImageUrl(serverUrl, item.images, ["backdrop"], { width: HERO_IMAGE_WIDTH }) ?? card.backdropUrl,
			playMediaFileId: undefined,
		},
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
		hero: {
			metadataId: item.metadata.id,
			title: item.metadata.title,
			eyebrow,
			typeLabel: episodeLabelOf(item) ?? typeLabelOf(item.metadata.type),
			year: undefined,
			rating: undefined,
			overview: undefined,
			backdropUrl: backdropOf(HERO_IMAGE_WIDTH),
			playMediaFileId: item.mediaFileId,
		},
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
	const candidates = [
		buildShelf(
			"continue",
			t().homeContinueWatching(),
			"landscape",
			continueItems.map((item) => buildContinueEntry(serverUrl, item, t().homeContinueWatching())),
		),
		buildShelf(
			"recentMovies",
			t().homeRecentlyAddedMovies(),
			"poster",
			(discover?.recentlyAddedMovies ?? []).map((item) => buildMetadataEntry(serverUrl, item, t().homeRecentlyAdded())),
		),
		buildShelf(
			"recentShows",
			t().homeRecentlyAddedShows(),
			"poster",
			(discover?.recentlyAddedShows ?? []).map((item) => buildMetadataEntry(serverUrl, item, t().homeRecentlyAdded())),
		),
		buildShelf(
			"recommended",
			t().homeRecommendations(),
			"poster",
			(discover?.recommendations ?? []).map((item) => buildMetadataEntry(serverUrl, item, t().homeRecommendedFor())),
		),
		buildShelf(
			"popular",
			t().homePopular(),
			"poster",
			popularItems.map((item) => buildMetadataEntry(serverUrl, item, t().homePopular())),
		),
	];
	return candidates.filter((shelf): shelf is HomeShelf => shelf !== undefined);
}

export function pickInitialHero(shelves: readonly HomeShelf[]): HomeHeroItem | undefined {
	const preferred = shelves.find((shelf) => shelf.key === "recommended")?.entries.at(0);
	return (preferred ?? shelves.at(0)?.entries.at(0))?.hero;
}
