import { useInfiniteQuery } from "@tanstack/react-query";
import { metadataCardFields } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";

export const LIBRARY_SORTS = ["createdAt", "sortTitle"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

const PAGE_SIZE = 36;

function fetchLibraryPage(libraryId: string, sort: LibrarySort, page: number, genreId?: string) {
	return reelvault.metadata.getAll({
		libraryIds: libraryId,
		...(genreId !== undefined ? { genreIds: genreId } : {}),
		fields: metadataCardFields,
		sortBy: sort,
		sortOrder: sort === "createdAt" ? "desc" : "asc",
		limit: PAGE_SIZE,
		page,
	});
}

type LibraryPage = Awaited<ReturnType<typeof fetchLibraryPage>>;

function getNextPageParam(last: LibraryPage, allPages: LibraryPage[]) {
	return last.page < last.totalPages ? allPages.length + 1 : undefined;
}

interface LibraryQueryOptions {
	genreId?: string;
}

export function useLibraryQuery(libraryId: string, sort: LibrarySort, options?: LibraryQueryOptions) {
	const genreId = options?.genreId;
	// Phone keys carry a trailing genre slot even when unset; TV keys omit it. Both are persisted cache keys.
	const queryKey =
		options === undefined
			? (["metadata", "library", libraryId, sort] as const)
			: (["metadata", "library", libraryId, sort, genreId] as const);
	return useInfiniteQuery({
		queryKey,
		initialPageParam: 1,
		getNextPageParam,
		queryFn: ({ pageParam }: { pageParam: number }) => fetchLibraryPage(libraryId, sort, pageParam, genreId),
		enabled: libraryId.length > 0,
	});
}
