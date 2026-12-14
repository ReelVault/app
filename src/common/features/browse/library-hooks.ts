import { useInfiniteQuery } from "@tanstack/react-query";
import { cardImagesInclude, metadataCardFields } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";

export const LIBRARY_SORTS = ["createdAt", "sortTitle"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

const PAGE_SIZE = 36;

function fetchLibraryPage(libraryId: string, sort: LibrarySort, cursor: string | undefined, genreId?: string) {
	return reelvault.metadata.getAll({
		libraryIds: libraryId,
		...(genreId !== undefined ? { genreIds: genreId } : {}),
		fields: metadataCardFields,
		include: cardImagesInclude,
		sortBy: sort,
		sortOrder: sort === "createdAt" ? "desc" : "asc",
		limit: PAGE_SIZE,
		...(typeof cursor === "string" ? { cursor } : {}),
	});
}

type LibraryPage = Awaited<ReturnType<typeof fetchLibraryPage>>;

// Only a string counts as a cursor; the first page has none.
// Keyset paging reads a library of any size; offset pages stop at the server's 10,000-row ceiling.
function getNextPageParam(last: LibraryPage) {
	return last.nextCursor;
}

interface LibraryQueryOptions {
	genreId?: string;
}

/**
 * The label of the active genre filter: the loaded list wins, and the name captured when the
 * genre was picked survives a failed genres refetch, so an active filter never loses its label.
 */
export function selectedGenreLabel(
	genres: ReadonlyArray<{ id: string; name: string }>,
	genreId: string | undefined,
	capturedName: string | undefined,
): string | undefined {
	if (genreId === undefined) return undefined;
	return genres.find((genre) => genre.id === genreId)?.name ?? capturedName;
}

export function useLibraryQuery(libraryId: string, sort: LibrarySort, options?: LibraryQueryOptions) {
	const ready = useSessionStore((state) => state.status === "ready");
	const genreId = options?.genreId;
	// Phone keys carry a trailing genre slot even when unset; TV keys omit it.
	const queryKey =
		options === undefined
			? (["metadata", "library", libraryId, sort] as const)
			: (["metadata", "library", libraryId, sort, genreId] as const);
	return useInfiniteQuery({
		queryKey,
		initialPageParam: undefined as string | undefined,
		getNextPageParam,
		queryFn: ({ pageParam }: { pageParam: string | undefined }) => fetchLibraryPage(libraryId, sort, pageParam, genreId),
		enabled: ready && libraryId.length > 0,
	});
}
