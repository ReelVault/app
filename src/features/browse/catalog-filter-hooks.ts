import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { metadataCardFields } from "@/client/queries/fields";
import { reelvault } from "@/client/runtime";

export type BrowseType = "all" | "movie" | "tv_show";

export interface BrowseFilters {
	type: BrowseType;
	genreId: string | undefined;
	decade: number | undefined;
}

export const EMPTY_BROWSE_FILTERS: BrowseFilters = {
	type: "all",
	genreId: undefined,
	decade: undefined,
};

const PAGE_SIZE = 36;
const OPTIONS_STALE_TIME = 600_000;

export function useCatalogFilterOptions() {
	return useQuery({
		queryKey: ["catalog", "filter-options"],
		queryFn: () => reelvault.catalog.getFilterOptions(),
		staleTime: OPTIONS_STALE_TIME,
	});
}

function fetchBrowsePage(filters: BrowseFilters, page: number) {
	return reelvault.metadata.getAll({
		type: filters.type === "all" ? undefined : filters.type,
		genreIds: filters.genreId,
		decade: filters.decade,
		fields: metadataCardFields,
		sortBy: "popularity",
		sortOrder: "desc",
		limit: PAGE_SIZE,
		page,
	});
}

type BrowsePage = Awaited<ReturnType<typeof fetchBrowsePage>>;

export function useBrowseItems(filters: BrowseFilters) {
	return useInfiniteQuery({
		queryKey: ["metadata", "browse", filters],
		initialPageParam: 1,
		getNextPageParam: (last: BrowsePage, allPages: BrowsePage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchBrowsePage(filters, pageParam),
	});
}
