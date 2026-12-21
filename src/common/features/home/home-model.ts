import type { ContinueWatchingItem } from "@reelvault/sdk/common";
import type { useRouter } from "expo-router";

import { metadataActionsFields, randomPickMediaFileFields } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";
import { resolveAction } from "@/common/features/viewer/viewer-logic";
import { translateActionCode } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { yearOf } from "@/common/lib/format";
import { type MediaCardLike, pickImageUrl, resolveImageUrl } from "@/common/lib/media-images";
import { showToast } from "@/common/lib/toast-store";

export interface HomeHeroMeta {
	metadataId: string;
	title: string;
	eyebrow: string;
	typeLabel: string | undefined;
	year: string | undefined;
	rating: number | undefined;
	overview: string | undefined;
	backdropUrl: string | undefined;
	playMediaFileId: string | undefined;
}

export interface HomeMetadataSource extends MediaCardLike {
	overview?: string | null;
}

export interface MetadataHeroMetaOptions {
	eyebrow: string;
	backdropWidth: number;
	backdropFallback: "anyImage" | "cardBackdrop";
	cardBackdropUrl?: string;
	yearMode: "slice" | "yearOf";
}

export interface ContinueWatchingHeroMetaOptions {
	eyebrow: string;
	backdropWidth: number;
	includeEpisodeTitle: boolean;
	fallbackToTypeLabel: boolean;
	backdropCacheKey: boolean;
}

export type HomeShelfKey = "continue" | "recentMovies" | "recentShows" | "recommended" | "popular" | "trending" | "top10";

/** True when any shelf behind the home screen failed, so a missing shelf is an error, not an empty one. */
export function anyHomeShelfFailed(flags: readonly boolean[]): boolean {
	return flags.some((flag) => flag);
}

/** One Top 10 entry: the server's rank beside the title it describes. */
interface RankedHomeMetadataSource {
	rank: number;
	metadata: HomeMetadataSource;
}

export interface HomeShelfSources {
	continueItems: readonly ContinueWatchingItem[];
	recentlyAddedMovies: readonly HomeMetadataSource[];
	recentlyAddedShows: readonly HomeMetadataSource[];
	recommendations: readonly HomeMetadataSource[];
	popularItems: readonly HomeMetadataSource[];
	trendingItems: readonly HomeMetadataSource[];
	top10Items: readonly RankedHomeMetadataSource[];
}

/** True when any home shelf carries at least one item, so the empty gate never hides available rails. */
export function homeHasShelfContent(sources: HomeShelfSources): boolean {
	return (
		sources.continueItems.length > 0 ||
		sources.recentlyAddedMovies.length > 0 ||
		sources.recentlyAddedShows.length > 0 ||
		sources.recommendations.length > 0 ||
		sources.popularItems.length > 0 ||
		sources.trendingItems.length > 0 ||
		sources.top10Items.length > 0
	);
}

export type HomeShelfDescriptor =
	| { key: "continue"; title: string; eyebrow: string; items: readonly ContinueWatchingItem[] }
	| { key: "top10"; title: string; eyebrow: string; items: readonly RankedHomeMetadataSource[] }
	| { key: Exclude<HomeShelfKey, "continue" | "top10">; title: string; eyebrow: string; items: readonly HomeMetadataSource[] };

export interface HomeShelfDescriptorOptions {
	order: readonly HomeShelfKey[];
	recommendationsOffset?: number;
}

function metadataTypeLabel(type: MediaCardLike["type"]): string {
	return type === "tv_show" ? t().metaSeries() : t().metaMovie();
}

function anyImageBackdropUrl(serverUrl: string | undefined, item: HomeMetadataSource, width: number): string | undefined {
	const backdrop =
		item.images?.find((image) => image.data !== null && image.imageType === "backdrop") ??
		item.images?.find((image) => image.data !== null);
	if (backdrop?.data === undefined || backdrop.data === null) return undefined;
	return resolveImageUrl(serverUrl, backdrop.data.id, { width, cacheKey: backdrop.data.updatedAt ?? undefined });
}

export function metadataHeroMeta(serverUrl: string | undefined, item: HomeMetadataSource, options: MetadataHeroMetaOptions): HomeHeroMeta {
	const score = item.rating?.avgScore;
	return {
		metadataId: item.id,
		title: item.title,
		eyebrow: options.eyebrow,
		typeLabel: metadataTypeLabel(item.type),
		year: options.yearMode === "slice" ? item.releaseDate?.slice(0, 4) : yearOf(item.releaseDate),
		rating: score !== undefined && score !== null && score > 0 ? score : undefined,
		overview: item.overview ?? undefined,
		backdropUrl:
			options.backdropFallback === "anyImage"
				? anyImageBackdropUrl(serverUrl, item, options.backdropWidth)
				: (options.cardBackdropUrl ?? pickImageUrl(serverUrl, item.images, ["backdrop"], { width: options.backdropWidth })),
		playMediaFileId: undefined,
	};
}

export function continueWatchingEpisodeLabel(item: ContinueWatchingItem, options: { includeEpisodeTitle: boolean }): string | undefined {
	const episode = item.episode;
	if (episode === null) return undefined;
	const prefix = `S${episode.seasonNumber}:E${episode.episodeNumber}`;
	return options.includeEpisodeTitle && episode.title !== null ? `${prefix} • ${episode.title}` : prefix;
}

export function continueWatchingHeroMeta(
	serverUrl: string | undefined,
	item: ContinueWatchingItem,
	options: ContinueWatchingHeroMetaOptions,
): HomeHeroMeta {
	const episodeLabel = continueWatchingEpisodeLabel(item, { includeEpisodeTitle: options.includeEpisodeTitle });
	return {
		metadataId: item.metadata.id,
		title: item.metadata.title,
		eyebrow: options.eyebrow,
		typeLabel: episodeLabel ?? (options.fallbackToTypeLabel ? metadataTypeLabel(item.metadata.type) : undefined),
		year: undefined,
		rating: undefined,
		overview: undefined,
		backdropUrl:
			item.backdropId === null
				? undefined
				: resolveImageUrl(serverUrl, item.backdropId, {
						width: options.backdropWidth,
						cacheKey: options.backdropCacheKey ? (item.backdropUpdatedAt ?? undefined) : undefined,
					}),
		playMediaFileId: item.mediaFileId,
	};
}

export function homeShelfDescriptors(sources: HomeShelfSources, options: HomeShelfDescriptorOptions): HomeShelfDescriptor[] {
	const recommendations =
		options.recommendationsOffset === undefined ? sources.recommendations : sources.recommendations.slice(options.recommendationsOffset);
	const byKey: Record<HomeShelfKey, HomeShelfDescriptor> = {
		continue: {
			key: "continue",
			title: t().homeContinueWatching(),
			eyebrow: t().homeContinueWatching(),
			items: sources.continueItems,
		},
		recentMovies: {
			key: "recentMovies",
			title: t().homeRecentlyAddedMovies(),
			eyebrow: t().homeRecentlyAdded(),
			items: sources.recentlyAddedMovies,
		},
		recentShows: {
			key: "recentShows",
			title: t().homeRecentlyAddedShows(),
			eyebrow: t().homeRecentlyAdded(),
			items: sources.recentlyAddedShows,
		},
		recommended: {
			key: "recommended",
			title: t().homeRecommendations(),
			eyebrow: t().homeRecommendedFor(),
			items: recommendations,
		},
		popular: {
			key: "popular",
			title: t().homePopular(),
			eyebrow: t().homePopular(),
			items: sources.popularItems,
		},
		trending: {
			key: "trending",
			title: t().homeTrending(),
			eyebrow: t().homeTrending(),
			items: sources.trendingItems,
		},
		top10: {
			key: "top10",
			title: t().homeTop10(),
			eyebrow: t().homeTop10(),
			items: sources.top10Items,
		},
	};
	return options.order.map((key) => byKey[key]).filter((descriptor) => descriptor.items.length > 0);
}

export interface MetadataActionsQuery {
	fields: typeof metadataActionsFields;
	include: ["actions"];
}

/** The play decision reads only `actions`, so the core row is projected to its id. */
export function metadataActionsQuery(): MetadataActionsQuery {
	return { fields: metadataActionsFields, include: ["actions"] };
}

export async function playMetadata(router: ReturnType<typeof useRouter>, metadataId: string, knownFileId?: string): Promise<void> {
	try {
		const actions = (await reelvault.metadata.get(metadataId, metadataActionsQuery())).actions;
		const play = resolveAction(actions, "play");
		if (!play.allowed) {
			showToast(translateActionCode(play.code), "error");
			return;
		}
	} catch {
		// The actions read failed: fall through to the suggestion path, which sends the
		// user to details on error, where the server decision gates Play again.
	}
	if (knownFileId !== undefined) {
		router.push(`/player/${knownFileId}`);
		return;
	}
	try {
		const suggestions = await reelvault.me.getPlaybackSuggestions(metadataId);
		// The smart-play suggestion is the server's play target; a null suggestion
		// means it resolved none, so details (not a locally guessed file) is next.
		const mediaFileId = suggestions.suggestion?.mediaFileId;
		if (mediaFileId === undefined) router.push(`/details/${metadataId}`);
		else router.push(`/player/${mediaFileId}`);
	} catch {
		router.push(`/details/${metadataId}`);
	}
}

/**
 * Fetches one random playable title and opens its details. An episode pick carries the episode id, so its
 * series is resolved through one projected media-file row, as the web random-pick dialog does.
 */
export async function openRandomPick(router: ReturnType<typeof useRouter>): Promise<void> {
	try {
		const pick = await reelvault.discover.getRandom();
		if (pick.type === "movie") {
			router.push(`/details/${pick.id}`);
			return;
		}
		const file = (await reelvault.media.list({ episodeId: pick.id, fields: randomPickMediaFileFields, limit: 1 })).data.at(0);
		if (file !== undefined) router.push(`/details/${file.metadataId}`);
		else showToast(t().errorGeneric(), "error");
	} catch {
		// No candidates or offline: stay on home instead of navigating nowhere.
		showToast(t().errorGeneric(), "error");
	}
}
