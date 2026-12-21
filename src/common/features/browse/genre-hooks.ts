import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { cardImagesInclude, metadataCardFields } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";
import { fetchCursorPages } from "@/common/features/browse/cursor-pages";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";

export type GenreSort = "createdAt" | "sortTitle";

export const GENRE_SORTS: readonly GenreSort[] = ["createdAt", "sortTitle"];

/** The other genre sort: the phone sort row toggles between the two orders. */
export function nextGenreSort(sort: GenreSort): GenreSort {
	return sort === "createdAt" ? "sortTitle" : "createdAt";
}

export function sortLabel(sort: GenreSort): string {
	return sort === "createdAt" ? t().sortNewest() : t().sortTitle();
}

const PAGE_SIZE = 36;
const GENRES_STALE_TIME = 600_000;

/** Genres list options, shared by the hook and prefetchers so a landed prefetch is the same cache entry. */
export function genresQueryOptions() {
	return {
		queryKey: ["genres", "list"],
		queryFn: async () => {
			const data = await fetchCursorPages((cursor) =>
				reelvault.genres.list({
					limit: 100,
					sortBy: "name",
					sortOrder: "asc",
					...(cursor !== undefined ? { cursor } : {}),
				}),
			);
			return { page: 1, limit: Math.max(data.length, 1), total: data.length, totalPages: 1, hasMore: false, data };
		},
		staleTime: GENRES_STALE_TIME,
	};
}

export function useGenres({ enabled = true }: { enabled?: boolean } = {}) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		...genresQueryOptions(),
		enabled: enabled && ready,
	});
}

export function useGenre(genreId: string) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: ["genres", "detail", genreId],
		queryFn: () => reelvault.genres.get(genreId),
		enabled: ready && genreId.length > 0,
		staleTime: GENRES_STALE_TIME,
	});
}

function fetchGenrePage(genreId: string, sort: GenreSort, page: number) {
	return reelvault.metadata.list({
		genreIds: genreId,
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		sortBy: sort,
		sortOrder: sort === "createdAt" ? "desc" : "asc",
		limit: PAGE_SIZE,
		page,
	});
}

type GenrePage = Awaited<ReturnType<typeof fetchGenrePage>>;

export function useGenreItems(genreId: string, sort: GenreSort) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useInfiniteQuery({
		queryKey: ["metadata", "genre", genreId, sort],
		initialPageParam: 1,
		getNextPageParam: (last: GenrePage, allPages: GenrePage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchGenrePage(genreId, sort, pageParam),
		enabled: ready && genreId.length > 0,
	});
}
