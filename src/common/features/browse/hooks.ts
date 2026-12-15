import type { CollectionSortMode } from "@reelvault/sdk/common";
import { type InfiniteData, useInfiniteQuery, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { watchlistOperationKey } from "@/common/api/mutation-outbox";
import { withDefaultListState } from "@/common/api/optimistic-updates";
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
} from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useAppMutation } from "@/common/api/use-app-mutation";
import { fetchCursorPages } from "@/common/features/browse/cursor-pages";
import { findRowInListQueries } from "@/common/features/browse/infinite-list";
import { groupEpisodesBySeason } from "@/common/features/details/details-logic";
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

/** The shelves the TV hero can draw slides from; only these carry `overview` (see `homeShelfFields`). */
const HOME_SHELF = { limit: 12, fields: homeShelfFields, include: cardImagesInclude } as const;
/** Rails no hero is ever built from: cards only, so no `overview` is fetched for them. */
const HOME_RAIL = { limit: 12, fields: metadataCardFields, include: cardImagesInclude } as const;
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
				queryFn: () => reelvault.discover.listRecentlyAdded({ ...HOME_RAIL, type: "movie" }),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("recently-added-shows"),
				queryFn: () => reelvault.discover.listRecentlyAdded({ ...HOME_RAIL, type: "tv_show" }),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("trending"),
				queryFn: () => reelvault.discover.listTrending(HOME_SHELF),
				...options,
			},
			{
				queryKey: queryKeys.discoverList("top10"),
				queryFn: () => reelvault.discover.listTop10({ limit: TOP10_LIMIT, fields: metadataCardFields, include: cardImagesInclude }),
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
	return reelvault.discover.listUpcoming({ type: "any", page, limit });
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
			reelvault.metadata.list({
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
		queryFn: () => reelvault.me.listContinueWatching({ limit }),
		enabled: ready,
	});
}

/** Libraries options, shared by the hook and prefetchers; the hook alone adds `refetchOnMount: "always"`. */
export function librariesQueryOptions() {
	return {
		queryKey: queryKeys.libraries,
		queryFn: () => reelvault.libraries.list({ fields: libraryFields }),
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
	return reelvault.companies.list({ fields: "id,name,imageId", sortBy: "name", sortOrder: "asc", limit: COMPANIES_PAGE_SIZE, page });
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
	return reelvault.collections.list({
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

const COLLECTIONS_SEGMENT_INDEX = 0;
const COLLECTIONS_BY_NAME_SEGMENT_INDEX = 1;
const COLLECTIONS_BY_NAME_SEGMENT = queryKeys.collectionsByName("")[COLLECTIONS_BY_NAME_SEGMENT_INDEX];

function isCollectionsListQueryKey(queryKey: readonly unknown[]): boolean {
	// The collections prefix also matches the by-id, items and search queries; only the list queries hold rows.
	return (
		queryKey[COLLECTIONS_SEGMENT_INDEX] === queryKeys.collections[COLLECTIONS_SEGMENT_INDEX] &&
		(queryKey.length === queryKeys.collections.length || queryKey[COLLECTIONS_BY_NAME_SEGMENT_INDEX] === COLLECTIONS_BY_NAME_SEGMENT)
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
	const identity = useSessionStore((state) => `${state.serverId ?? ""}#${state.activeProfile?.id ?? ""}`);
	const cachedPreview = useRef<{ collectionId: string; identity: string; preview: CollectionPreview | undefined } | null>(null);
	const refreshPreview = useCallback((): CollectionPreview | undefined => {
		const current = cachedPreview.current;
		const next = readCollectionPreview(collectionId);
		if (current?.collectionId === collectionId && current.identity === identity && sameCollectionPreview(current.preview, next))
			return current.preview;
		cachedPreview.current = { collectionId, identity, preview: next };
		return next;
	}, [collectionId, identity]);
	const getSnapshot = useCallback((): CollectionPreview | undefined => {
		const current = cachedPreview.current;
		return current?.collectionId === collectionId && current.identity === identity ? current.preview : refreshPreview();
	}, [collectionId, identity, refreshPreview]);
	const subscribe = useCallback(
		(onStoreChange: () => void) =>
			queryClient.getQueryCache().subscribe(() => {
				const current = cachedPreview.current;
				const primed = current?.collectionId === collectionId && current.identity === identity;
				const before = primed ? current.preview : undefined;
				const after = refreshPreview();
				if (!(primed && sameCollectionPreview(before, after))) onStoreChange();
			}),
		[collectionId, identity, refreshPreview],
	);
	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useCollection(collectionId: string) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.collection(collectionId),
		queryFn: () => reelvault.collections.get(collectionId, { fields: collectionListFields }),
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
	return reelvault.metadata.list({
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
	return reelvault.metadata.get(metadataId, {
		fields: metadataDetailsFields,
		include: ["state", "images", "genres", "collection", "actions"],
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
		reelvault.me.listRatings({ metadataId, fields: "id,rating", limit: 1 }),
		reelvault.me.listWatchedHistory({ metadataId, fields: "id", limit: 1 }),
	]);
	return {
		progress,
		smartPlay: suggestions.suggestion,
		rating: ratings.data[0]?.rating ?? null,
		isWatched: (watchedHistory.total ?? 0) > 0,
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
	const files = await reelvault.media.list({ metadataId, fields: detailsMediaFileFields, limit: 500 });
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
async function fetchDetailsSeasons(metadataId: string) {
	// The by-id `seasons` fragment is the first page (20); anything beyond it pages through the seasons route.
	const seasonsPage = async () => {
		const fragment = await reelvault.metadata.get(metadataId, {
			fields: detailsSeasonsFragmentFields,
			include: ["seasons"],
		});
		const seasonsFragment = fragment.seasons;
		if (seasonsFragment === undefined || !seasonsFragment.hasMore) return seasonsFragment?.data ?? [];
		return fetchCursorPages((cursor) =>
			reelvault.seasons.list({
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
			reelvault.episodes.list({
				metadataId,
				fields: detailsEpisodeFields,
				include: ["mediaFiles"],
				sortBy: "episodeNumber",
				sortOrder: "asc",
				limit: 500,
				...(cursor !== undefined ? { cursor } : {}),
			}),
		),
	]);
	// The server applies the active profile's effective episode order and specials policy to this
	// metadata-scoped episodes read (including the explicit episodeNumber/asc sort above), and hidden
	// specials are already filtered out. Grouping only attaches episodes to their season, preserving
	// the server order within each season; it must not re-sort or re-filter.
	return groupEpisodesBySeason(seasons, episodes);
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
		queryFn: async () => (await reelvault.metadata.get(metadataId ?? "", { fields: castFields, include: ["cast"] })).cast,
		enabled: ready && Boolean(metadataId),
		staleTime: 300_000,
	});
}

function fetchSimilar(metadataId: string) {
	return reelvault.metadata.listSimilar(metadataId, { fields: metadataCardFields });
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
 * One watchlist page as cards: the default list's items in list order, each carrying its title card.
 * The page keeps the server's paging numbers so the list can ask for the next one.
 */
async function fetchWatchlistPage(page: number) {
	const entries = await reelvault.playlists.listDefaultItems({
		fields: metadataCardFields,
		include: ["metadata"],
		page,
		limit: WATCHLIST_PAGE_SIZE,
	});
	const paging = { page: entries.page, totalPages: entries.totalPages, total: entries.total };
	// Titles missing from the catalog drop out.
	const data = entries.data.flatMap((entry) => (entry.metadata === undefined ? [] : [entry.metadata]));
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
	// The provider client of the identity active when the mutation runs: the
	// optimistic write and its rollback stay in that identity's cache even if
	// the identity switches while the request is in flight.
	const client = useQueryClient();
	const detailsKey = queryKeys.details(metadataId);
	return useAppMutation<unknown, boolean, { previousDetails: Awaited<ReturnType<typeof fetchDetails>> | undefined }>({
		mutationFn: async (inDefaultList: boolean) =>
			inDefaultList ? reelvault.playlists.deleteFromDefaultList(metadataId) : reelvault.playlists.addToDefaultList(metadataId),
		outbox: (inDefaultList) => ({
			key: watchlistOperationKey(metadataId),
			kind: "watchlist",
			payload: { metadataId, inDefaultList: !inDefaultList },
		}),
		onMutate: async (inDefaultList) => {
			await client.cancelQueries({ queryKey: detailsKey, exact: true });
			const previousDetails = client.getQueryData<Awaited<ReturnType<typeof fetchDetails>>>(detailsKey);
			const optimistic = withDefaultListState(previousDetails, !inDefaultList);
			if (optimistic !== undefined) client.setQueryData(detailsKey, optimistic);
			return { previousDetails };
		},
		onError: (_error, _variables, context) => {
			if (context?.previousDetails !== undefined) client.setQueryData(detailsKey, context.previousDetails);
		},
		invalidateOnSettled: [detailsKey, queryKeys.watchlist],
	});
}
