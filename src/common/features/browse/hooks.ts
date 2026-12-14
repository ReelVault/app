import type { CollectionSortMode } from "@reelvault/sdk/common";
import { type InfiniteData, useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { watchlistOperationKey } from "@/common/api/mutation-outbox";
import { withWatchlistState } from "@/common/api/optimistic-updates";
import {
	cardImagesInclude,
	castFields,
	collectionListFields,
	detailsEpisodeFields,
	detailsMediaFileFields,
	detailsSeasonFields,
	detailsSeasonsFragmentFields,
	homeShelfFields,
	libraryFields,
	metadataCardFields,
	metadataDetailsFields,
	watchlistFields,
} from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useAppMutation } from "@/common/api/use-app-mutation";
import { fetchCursorPages } from "@/common/features/browse/cursor-pages";
import { findRowInListQueries } from "@/common/features/browse/infinite-list";
import { anyHomeShelfFailed } from "@/common/features/home/home-model";
import { useSessionStore } from "@/common/features/session/session-store";
import { type CollectionSort, collectionSort } from "@/common/lib/collection-sort";
import { noop } from "@/common/lib/noop";

export function useServerUrl(): string | undefined {
	return useSessionStore((state) => state.serverUrl);
}

function useSessionReady(): boolean {
	return useSessionStore((state) => state.status === "ready");
}

const HOME_SHELF = { limit: 12, fields: homeShelfFields, include: cardImagesInclude } as const;
const TOP10_LIMIT = 10;

/**
 * The discover lists the home screen draws, each from its own resource so the hero and the first rail
 * appear as soon as recommendations answer and the other rails fill in as theirs do. The screen waits
 * for recommendations only; a list that has not answered yet is empty.
 */
export function useDiscover() {
	const ready = useSessionReady();
	const options = { staleTime: 60_000, enabled: ready } as const;

	return useQueries({
		queries: [
			{
				queryKey: queryKeys.discoverList("recommendations"),
				queryFn: () => reelvault.discover.listRecommendations(HOME_SHELF),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("recently-added-movies"),
				queryFn: () => reelvault.discover.listRecentlyAdded({ ...HOME_SHELF, type: "movie" }),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("recently-added-shows"),
				queryFn: () => reelvault.discover.listRecentlyAdded({ ...HOME_SHELF, type: "tv_show" }),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("trending"),
				queryFn: () => reelvault.discover.listTrending(HOME_SHELF),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("top10"),
				queryFn: () => reelvault.discover.getTop10({ limit: TOP10_LIMIT, fields: homeShelfFields, include: cardImagesInclude }),
				...options,
			},
		],
		combine: ([recommendations, recentlyAddedMovies, recentlyAddedShows, trending, top10]) => ({
			data: {
				recommendations: recommendations.data?.data ?? [],
				recentlyAddedMovies: recentlyAddedMovies.data?.data ?? [],
				recentlyAddedShows: recentlyAddedShows.data?.data ?? [],
				trending: trending.data?.data ?? [],
				top10: top10.data?.items ?? [],
			},
			isLoading: recommendations.isLoading,
			isError: recommendations.isError,
			anyShelfFailed: anyHomeShelfFailed([
				recommendations.isError,
				recentlyAddedMovies.isError,
				recentlyAddedShows.isError,
				trending.isError,
				top10.isError,
			]),
			isRefetching:
				recommendations.isRefetching ||
				recentlyAddedMovies.isRefetching ||
				recentlyAddedShows.isRefetching ||
				trending.isRefetching ||
				top10.isRefetching,
			refetch: async () =>
				await Promise.all([
					recommendations.refetch(),
					recentlyAddedMovies.refetch(),
					recentlyAddedShows.refetch(),
					trending.refetch(),
					top10.refetch(),
				]),
		}),
	});
}

function fetchUpcomingPage(page: number, limit: number) {
	return reelvault.discover.getUpcoming({ type: "any", page, limit });
}

type UpcomingPage = Awaited<ReturnType<typeof fetchUpcomingPage>>;

/** Upcoming options, shared by the hook and prefetchers so a landed prefetch is the same cache entry. */
export function upcomingQueryOptions(limit = 40) {
	return {
		queryKey: ["upcoming", limit],
		initialPageParam: 1,
		getNextPageParam: (last: UpcomingPage) => (last.page < last.totalPages ? last.page + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchUpcomingPage(pageParam, limit),
		staleTime: 300_000,
	};
}

export function useUpcoming(limit = 40) {
	const ready = useSessionReady();
	return useInfiniteQuery({
		...upcomingQueryOptions(limit),
		enabled: ready,
	});
}

export function usePopular(limit = 12) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.popular, limit],
		queryFn: () =>
			reelvault.metadata.getAll({
				fields: metadataCardFields,
				include: cardImagesInclude,
				sortBy: "popularity",
				sortOrder: "desc",
				limit,
			}),
		staleTime: 300_000,
		enabled: ready,
	});
}

export function useContinueWatching(limit = 15) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.continueWatching, limit],
		queryFn: () => reelvault.me.getContinueWatching({ limit }),
		enabled: ready,
	});
}

/** Libraries options, shared by the hook and prefetchers; the hook alone adds `refetchOnMount: "always"`. */
export function librariesQueryOptions() {
	return {
		queryKey: queryKeys.libraries,
		queryFn: () => reelvault.libraries.getAll({ fields: libraryFields }),
	};
}

export function useLibraries() {
	const ready = useSessionReady();
	return useQuery({
		...librariesQueryOptions(),
		enabled: ready,
		refetchOnMount: "always",
	});
}

const COMPANIES_PAGE_SIZE = 60;

function fetchCompaniesPage(page: number) {
	return reelvault.companies.getAll({ fields: "id,name,imageId", sortBy: "name", sortOrder: "asc", limit: COMPANIES_PAGE_SIZE, page });
}

type CompaniesPage = Awaited<ReturnType<typeof fetchCompaniesPage>>;

/** Every company by name, one page at a time, so a large catalog is never cut off after the first letters. */
export function useCompanies() {
	const ready = useSessionReady();
	return useInfiniteQuery({
		queryKey: queryKeys.companies,
		initialPageParam: 1,
		getNextPageParam: (last: CompaniesPage, allPages: CompaniesPage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchCompaniesPage(pageParam),
		enabled: ready,
		staleTime: 300_000,
	});
}

const COLLECTIONS_PAGE_SIZE = 40;
const COLLECTION_ITEMS_PAGE_SIZE = 36;

function fetchCollectionsPage(page: number, name: string | undefined) {
	return reelvault.collections.getAll({
		page,
		limit: COLLECTIONS_PAGE_SIZE,
		fields: collectionListFields,
		...(name !== undefined ? { name } : {}),
	});
}

type CollectionsPage = Awaited<ReturnType<typeof fetchCollectionsPage>>;

/**
 * The collections list options, shared by the list hook and prefetchers so a landed prefetch is the
 * same cache entry the hook reads — no hand-copied key, fetcher or staleTime to drift.
 */
export function collectionsQueryOptions(name?: string) {
	return {
		queryKey: name === undefined ? queryKeys.collections : queryKeys.collectionsByName(name),
		initialPageParam: 1,
		getNextPageParam: (last: CollectionsPage, allPages: CollectionsPage[]) =>
			last.page < last.totalPages ? allPages.length + 1 : undefined,
		queryFn: ({ pageParam }: { pageParam: number }) => fetchCollectionsPage(pageParam, name),
		staleTime: 60_000,
	};
}

/** Collections list; a non-empty `name` filters it server-side. */
export function useCollections(name?: string) {
	const ready = useSessionReady();
	const nameFilter = name !== undefined && name.trim().length > 0 ? name.trim() : undefined;
	return useInfiniteQuery({
		...collectionsQueryOptions(nameFilter),
		enabled: ready,
	});
}

type CollectionPreview = Pick<CollectionsPage["data"][number], "metadataCount" | "posterImages" | "sortMode">;

const COLLECTIONS_BY_NAME_SEGMENT = queryKeys.collectionsByName("")[1];

function isCollectionsListQueryKey(queryKey: readonly unknown[]): boolean {
	// The collections prefix also matches the by-id, items and search queries; only the list queries hold rows.
	return (
		queryKey[0] === queryKeys.collections[0] &&
		(queryKey.length === queryKeys.collections.length || queryKey[1] === COLLECTIONS_BY_NAME_SEGMENT)
	);
}

function readCollectionPreview(collectionId: string): CollectionPreview | undefined {
	const row = findRowInListQueries(
		queryClient.getQueriesData<InfiniteData<CollectionsPage>>({ queryKey: queryKeys.collections }),
		collectionId,
		isCollectionsListQueryKey,
	);
	return row === undefined ? undefined : { metadataCount: row.metadataCount, posterImages: row.posterImages, sortMode: row.sortMode };
}

function sameCollectionPreview(a: CollectionPreview | undefined, b: CollectionPreview | undefined): boolean {
	if (a === b) return true;
	if (a === undefined || b === undefined) return false;
	return a.metadataCount === b.metadataCount && a.sortMode === b.sortMode && a.posterImages === b.posterImages;
}

/**
 * The count, collage posters and sort mode from the cached collections list row for a collection.
 * The by-id route returns them too, so a detail opened from the list reuses the row that was on
 * screen and the items grid can start without waiting for the by-id query; a cold deep link has no
 * cached row. Subscribes to the query cache (without fetching) so a list page landing after mount
 * fills the preview in; the snapshot stays cached between cache events.
 */
export function useCollectionPreview(collectionId: string): CollectionPreview | undefined {
	const cachedPreview = useRef<{ collectionId: string; preview: CollectionPreview | undefined } | undefined>(undefined);
	const refreshPreview = useCallback((): CollectionPreview | undefined => {
		const current = cachedPreview.current;
		const next = readCollectionPreview(collectionId);
		if (current?.collectionId === collectionId && sameCollectionPreview(current.preview, next)) return current.preview;
		cachedPreview.current = { collectionId, preview: next };
		return next;
	}, [collectionId]);
	const getSnapshot = useCallback((): CollectionPreview | undefined => {
		const current = cachedPreview.current;
		return current?.collectionId === collectionId ? current.preview : refreshPreview();
	}, [collectionId, refreshPreview]);
	const subscribe = useCallback(
		(onStoreChange: () => void) =>
			queryClient.getQueryCache().subscribe(() => {
				const current = cachedPreview.current;
				const primed = current?.collectionId === collectionId;
				const before = primed ? current.preview : undefined;
				const after = refreshPreview();
				if (!(primed && sameCollectionPreview(before, after))) onStoreChange();
			}),
		[collectionId, refreshPreview],
	);
	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useCollection(collectionId: string) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.collection(collectionId),
		queryFn: () => reelvault.collections.getById(collectionId, { fields: collectionListFields }),
		enabled: ready && collectionId.length > 0,
		staleTime: 60_000,
	});
}

function fetchCollectionItems(
	collectionId: string,
	sortBy: CollectionSort["sortBy"],
	sortOrder: CollectionSort["sortOrder"],
	page: number,
) {
	return reelvault.metadata.getAll({
		collectionIds: collectionId,
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		sortBy,
		sortOrder,
		limit: COLLECTION_ITEMS_PAGE_SIZE,
		page,
	});
}

type CollectionItemsPage = Awaited<ReturnType<typeof fetchCollectionItems>>;

export function useCollectionItems(collectionId: string, sortMode?: CollectionSortMode) {
	const ready = useSessionReady();
	const { sortBy, sortOrder } = collectionSort(sortMode);
	return useInfiniteQuery({
		queryKey: [...queryKeys.collectionItems(collectionId), sortBy, sortOrder],
		initialPageParam: 1,
		getNextPageParam: (last: CollectionItemsPage, allPages: CollectionItemsPage[]) =>
			last.page < last.totalPages ? allPages.length + 1 : undefined,
		queryFn: ({ pageParam }: { pageParam: number }) => fetchCollectionItems(collectionId, sortBy, sortOrder, pageParam),
		enabled: ready && collectionId.length > 0,
		staleTime: 60_000,
	});
}

function fetchDetails(metadataId: string) {
	return reelvault.metadata.getById(metadataId, {
		fields: metadataDetailsFields,
		include: ["state", "images", "genres", "collection"],
	});
}

/** The title itself plus its watchlist/watch state; the only request the details hero waits for. */
export function useDetails(metadataId: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.details(metadataId ?? ""),
		queryFn: () => fetchDetails(metadataId ?? ""),
		enabled: ready && Boolean(metadataId),
	});
}

/**
 * Playback progress, the smart-play suggestion, the user's rating bucket and whether any file was
 * ever watched, in parallel so the play button and the per-episode bars fill in together.
 */
async function fetchDetailsProgress(metadataId: string) {
	const [progress, suggestions, ratings, watchedHistory] = await Promise.all([
		reelvault.me.getPlaybackProgress({ metadataId, include: ["episodes", "fileProgress"] }),
		reelvault.me.getPlaybackSuggestions(metadataId),
		reelvault.me.getRatings({ metadataId, fields: "id,rating", limit: 1 }),
		reelvault.me.getWatchedHistory({ metadataId, fields: "id", limit: 1 }),
	]);
	return {
		progress,
		smartPlay: suggestions.suggestion,
		rating: ratings.data[0]?.rating ?? null,
		isWatched: watchedHistory.total > 0,
	};
}

export type DetailsProgressData = Awaited<ReturnType<typeof fetchDetailsProgress>>;

export function useDetailsProgress(metadataId: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.details(metadataId ?? ""), "progress"],
		queryFn: () => fetchDetailsProgress(metadataId ?? ""),
		enabled: ready && Boolean(metadataId),
	});
}

async function fetchDetailsMediaFiles(metadataId: string) {
	const files = await reelvault.media.getAll({ metadataId, fields: detailsMediaFileFields, limit: 500 });
	return files.data;
}

/** Top-level movie files on their own request, so a movie's duration and play fallback fill in after the hero. */
export function useDetailsMediaFiles(metadataId: string | undefined, metadataType: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.details(metadataId ?? ""), "media-files"],
		queryFn: () => fetchDetailsMediaFiles(metadataId ?? ""),
		enabled: ready && Boolean(metadataId) && metadataType === "movie",
		staleTime: 300_000,
	});
}

// The server strips `mediaFiles` from episode rows unless it is included, whatever `fields` says.
// Spread into the query because the SDK's list type does not declare `include` yet.
const EPISODE_INCLUDES = { include: ["mediaFiles"] };

async function fetchDetailsSeasons(metadataId: string) {
	// The by-id `seasons` fragment is the first page (20); anything beyond it pages through the seasons route.
	const seasonsPage = async () => {
		const fragment = await reelvault.metadata.getById(metadataId, {
			fields: detailsSeasonsFragmentFields,
			include: ["seasons"],
		});
		if (!fragment.seasons.hasMore) return fragment.seasons.data;
		return fetchCursorPages((cursor) =>
			reelvault.seasons.getAll({
				metadataId,
				fields: detailsSeasonFields,
				sortBy: "seasonNumber",
				sortOrder: "asc",
				limit: 500,
				...(cursor !== undefined ? { cursor } : {}),
			}),
		);
	};
	const [seasons, episodes] = await Promise.all([
		seasonsPage(),
		fetchCursorPages((cursor) =>
			reelvault.episodes.getAll({
				metadataId,
				fields: detailsEpisodeFields,
				...EPISODE_INCLUDES,
				sortBy: "episodeNumber",
				sortOrder: "asc",
				limit: 500,
				...(cursor !== undefined ? { cursor } : {}),
			}),
		),
	]);
	// Raw episodes are aired order including specials; the removed details view applied the profile ordering policy.
	const episodesBySeason = new Map<string, Array<(typeof episodes)[number]>>();
	for (const episode of episodes) {
		const grouped = episodesBySeason.get(episode.seasonId);
		if (grouped === undefined) episodesBySeason.set(episode.seasonId, [episode]);
		else grouped.push(episode);
	}
	return seasons.map((season) => ({ ...season, episodes: episodesBySeason.get(season.id) ?? [] }));
}

/** The episode tree on its own request, so the header and the play button never wait for every episode. */
export function useDetailsSeasons(metadataId: string | undefined, metadataType: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.details(metadataId ?? ""), "seasons"],
		queryFn: () => fetchDetailsSeasons(metadataId ?? ""),
		enabled: ready && Boolean(metadataId) && metadataType === "tv_show",
		staleTime: 300_000,
	});
}

/** The cast of a title from its own request; the details screen draws without it and fills the cast section in. */
export function useCast(metadataId: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.cast(metadataId ?? ""),
		queryFn: async () => (await reelvault.metadata.getById(metadataId ?? "", { fields: castFields, include: ["cast"] })).cast,
		enabled: ready && Boolean(metadataId),
		staleTime: 300_000,
	});
}

function fetchSimilar(metadataId: string) {
	return reelvault.metadata.getSimilar(metadataId, { fields: metadataCardFields });
}

export async function prefetchDetails(metadataId: string): Promise<void> {
	const [details] = await Promise.all([
		queryClient.query({ queryKey: queryKeys.details(metadataId), queryFn: () => fetchDetails(metadataId) }).catch(noop),
		queryClient
			.query({ queryKey: [...queryKeys.details(metadataId), "progress"], queryFn: () => fetchDetailsProgress(metadataId) })
			.catch(noop),
		queryClient.query({ queryKey: queryKeys.similar(metadataId), queryFn: () => fetchSimilar(metadataId) }).catch(noop),
	]);
	if (details === undefined) return;
	if (details.type === "movie") {
		await queryClient
			.query({ queryKey: [...queryKeys.details(metadataId), "media-files"], queryFn: () => fetchDetailsMediaFiles(metadataId) })
			.catch(noop);
		return;
	}
	await queryClient
		.query({ queryKey: [...queryKeys.details(metadataId), "seasons"], queryFn: () => fetchDetailsSeasons(metadataId) })
		.catch(noop);
}

export function useSimilar(metadataId: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.similar(metadataId ?? ""),
		queryFn: () => fetchSimilar(metadataId ?? ""),
		enabled: ready && Boolean(metadataId),
	});
}

const WATCHLIST_PAGE_SIZE = 36;

/**
 * One watchlist page as cards: the page of entries projected to ids, then one batch of card fields for
 * those ids. The page keeps the server's paging numbers so the list can ask for the next one.
 */
async function fetchWatchlistPage(page: number) {
	const entries = await reelvault.me.getWatchlist({
		fields: watchlistFields,
		sortBy: "createdAt",
		sortOrder: "desc",
		page,
		limit: WATCHLIST_PAGE_SIZE,
	});
	const paging = { page: entries.page, totalPages: entries.totalPages, total: entries.total };
	const metadataIds = entries.data.map((entry) => entry.metadataId);
	if (metadataIds.length === 0) return { ...paging, data: [] };
	// limit covers every id on the page, whatever the server default is.
	const cards = await reelvault.metadata.getAll({
		metadataIds: metadataIds.join(","),
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		limit: metadataIds.length,
	});
	const byId = new Map(cards.data.map((card) => [card.id, card]));
	// Watchlist entry order wins; titles missing from the catalog drop out.
	const data = metadataIds.flatMap((metadataId) => {
		const card = byId.get(metadataId);
		return card === undefined ? [] : [card];
	});
	return { ...paging, data };
}

type WatchlistPage = Awaited<ReturnType<typeof fetchWatchlistPage>>;

/** The watchlist options, shared by the hook and prefetchers like `collectionsQueryOptions`. */
export const watchlistQueryOptions = {
	queryKey: queryKeys.watchlist,
	initialPageParam: 1,
	getNextPageParam: (last: WatchlistPage) => (last.page < last.totalPages ? last.page + 1 : undefined),
	queryFn: ({ pageParam }: { pageParam: number }) => fetchWatchlistPage(pageParam),
};

export function useWatchlist() {
	const ready = useSessionReady();
	return useInfiniteQuery({
		...watchlistQueryOptions,
		enabled: ready,
	});
}

export function useToggleWatchlist(metadataId: string) {
	const detailsKey = queryKeys.details(metadataId);
	return useAppMutation<unknown, boolean, { previousDetails: Awaited<ReturnType<typeof fetchDetails>> | undefined }>({
		mutationFn: async (inWatchlist: boolean) =>
			inWatchlist ? reelvault.me.removeFromWatchlist(metadataId) : reelvault.me.addToWatchlist(metadataId),
		outbox: (inWatchlist) => ({
			key: watchlistOperationKey(metadataId),
			kind: "watchlist",
			payload: { metadataId, inWatchlist: !inWatchlist },
		}),
		onMutate: async (inWatchlist) => {
			await queryClient.cancelQueries({ queryKey: detailsKey, exact: true });
			const previousDetails = queryClient.getQueryData<Awaited<ReturnType<typeof fetchDetails>>>(detailsKey);
			const optimistic = withWatchlistState(previousDetails, !inWatchlist);
			if (optimistic !== undefined) queryClient.setQueryData(detailsKey, optimistic);
			return { previousDetails };
		},
		onError: (_error, _variables, context) => {
			if (context?.previousDetails !== undefined) queryClient.setQueryData(detailsKey, context.previousDetails);
		},
		invalidateOnSettled: [detailsKey, queryKeys.watchlist],
	});
}
