import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { metadataCardFields, metadataCardInclude } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";

export type GenreSort = "createdAt" | "sortTitle";

export function sortLabel(sort: GenreSort): string {
	return sort === "createdAt" ? t().sortNewest() : t().sortTitle();
}

const PAGE_SIZE = 36;
const GENRES_STALE_TIME = 600_000;

export function useGenres({ enabled = true }: { enabled?: boolean } = {}) {
	return useQuery({
		queryKey: ["genres", "list"],
		queryFn: () => reelvault.genres.getAll({ limit: 100, sortBy: "name", sortOrder: "asc" }),
		staleTime: GENRES_STALE_TIME,
		enabled,
	});
}

export function useGenre(genreId: string) {
	return useQuery({
		queryKey: ["genres", "detail", genreId],
		queryFn: () => reelvault.genres.getById(genreId),
		enabled: genreId.length > 0,
		staleTime: GENRES_STALE_TIME,
	});
}

function fetchGenrePage(genreId: string, sort: GenreSort, page: number) {
	return reelvault.metadata.getAll({
		genreIds: genreId,
		fields: metadataCardFields,
		include: metadataCardInclude,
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
	return useInfiniteQuery({
		queryKey: ["metadata", "genre", genreId, sort],
		initialPageParam: 1,
		getNextPageParam: (last: GenrePage, allPages: GenrePage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchGenrePage(genreId, sort, pageParam),
		enabled: genreId.length > 0,
	});
}
