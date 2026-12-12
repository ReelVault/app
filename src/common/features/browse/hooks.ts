import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import {
	collectionListFields,
	libraryFields,
	metadataCardFields,
	metadataDetailsFields,
	watchlistFields,
} from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { type CollectionSort, collectionSort } from "@/common/lib/collection-sort";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";

export function useServerUrl(): string | undefined {
	return useSessionStore((state) => state.serverUrl);
}

function useSessionReady(): boolean {
	return useSessionStore((state) => state.status === "ready");
}

/** The lists of the home screen, fetched in parallel from their own resources. */
async function fetchDiscover() {
	const list = { limit: 12 } as const;
	const [recommendations, recommendedMovies, recommendedShows, trending, recentlyAddedMovies, recentlyAddedShows] = await Promise.all([
		reelvault.discover.listRecommendations({ ...list, include: "reasons" }),
		reelvault.discover.listRecommendations({ ...list, type: "movie" }),
		reelvault.discover.listRecommendations({ ...list, type: "tv_show" }),
		reelvault.discover.listTrending(list),
		reelvault.discover.listRecentlyAdded({ ...list, type: "movie" }),
		reelvault.discover.listRecentlyAdded({ ...list, type: "tv_show" }),
	]);

	return {
		recommendations: recommendations.data,
		recommendationReasons: recommendations.reasons,
		recommendedMovies: recommendedMovies.data,
		recommendedShows: recommendedShows.data,
		trending: trending.data,
		recentlyAddedMovies: recentlyAddedMovies.data,
		recentlyAddedShows: recentlyAddedShows.data,
	};
}

export function useDiscover() {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.discover,
		queryFn: fetchDiscover,
		staleTime: 60_000,
		enabled: ready,
	});
}

export function useUpcoming(limit = 40) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: ["upcoming", limit],
		queryFn: () => reelvault.discover.getUpcoming({ type: "any", limit }),
		staleTime: 300_000,
		enabled: ready,
	});
}

export function usePopular(limit = 12) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.popular, limit],
		queryFn: () => reelvault.metadata.getAll({ fields: metadataCardFields, sortBy: "popularity", sortOrder: "desc", limit }),
		staleTime: 300_000,
		enabled: ready,
	});
}

export function useContinueWatching(limit = 15) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: [...queryKeys.continueWatching, limit],
		queryFn: () => reelvault.me.getContinueWatching(limit),
		enabled: ready,
	});
}

export function useLibraries() {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.libraries,
		queryFn: () => reelvault.libraries.getAll({ fields: libraryFields }),
		enabled: ready,
		refetchOnMount: "always",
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

/** Collections list; a non-empty `name` filters it server-side. */
export function useCollections(name?: string) {
	const ready = useSessionReady();
	const nameFilter = name !== undefined && name.trim().length > 0 ? name.trim() : undefined;
	return useInfiniteQuery({
		queryKey: nameFilter === undefined ? queryKeys.collections : queryKeys.collectionsByName(nameFilter),
		initialPageParam: 1,
		getNextPageParam: (last: CollectionsPage, allPages: CollectionsPage[]) =>
			last.page < last.totalPages ? allPages.length + 1 : undefined,
		queryFn: ({ pageParam }: { pageParam: number }) => fetchCollectionsPage(pageParam, nameFilter),
		staleTime: 60_000,
		enabled: ready,
	});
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
		sortBy,
		sortOrder,
		limit: COLLECTION_ITEMS_PAGE_SIZE,
		page,
	});
}

type CollectionItemsPage = Awaited<ReturnType<typeof fetchCollectionItems>>;

export function useCollectionItems(collectionId: string, sortMode?: string) {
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

export function useDetailsView(metadataId: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.details(metadataId ?? ""),
		queryFn: () =>
			reelvault.metadata.getDetailsView(metadataId ?? "", {
				include: ["mediaFiles", "seasons", "smartPlay", "userState"],
				fields: metadataDetailsFields,
			}),
		enabled: ready && Boolean(metadataId),
	});
}

export async function prefetchDetails(metadataId: string): Promise<void> {
	await Promise.all([
		queryClient
			.query({
				queryKey: queryKeys.details(metadataId),
				queryFn: () =>
					reelvault.metadata.getDetailsView(metadataId, {
						include: ["mediaFiles", "seasons", "smartPlay", "userState"],
						fields: metadataDetailsFields,
					}),
			})
			.catch(noop),
		queryClient
			.query({
				queryKey: queryKeys.similar(metadataId),
				queryFn: () => reelvault.metadata.getSimilar(metadataId, { fields: metadataCardFields }),
			})
			.catch(noop),
	]);
}

export function useSimilar(metadataId: string | undefined) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.similar(metadataId ?? ""),
		queryFn: () => reelvault.metadata.getSimilar(metadataId ?? "", { fields: metadataCardFields }),
		enabled: ready && Boolean(metadataId),
	});
}

export function useWatchlist() {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.watchlist,
		// Server-side hydration (hydrate=true) — one request replaces the old
		// sequential list→metadata waterfall.
		queryFn: async () => {
			const entries = await reelvault.me.getWatchlist({
				fields: watchlistFields,
				sortBy: "createdAt",
				sortOrder: "desc",
				hydrate: true,
			});
			// hydrate:true is a 1.2 server contract — X.Y release lines move together.
			return entries.data.map((entry) => entry.metadata);
		},
		enabled: ready,
	});
}

export function useToggleWatchlist(metadataId: string) {
	return useMutation({
		mutationFn: async (inWatchlist: boolean) =>
			inWatchlist ? reelvault.me.removeFromWatchlist(metadataId) : reelvault.me.addToWatchlist(metadataId),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(metadataId) }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.watchlist }));
		},
	});
}
