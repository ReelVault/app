import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { cardImagesInclude, metadataCardFields } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";
import { useServerUrl } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";

export type BrowseType = "all" | "movie" | "tv_show";

export interface BrowseFilters {
	type: BrowseType;
	genreId: string | undefined;
	decade: number | undefined;
}

export interface BrowseFilterOption<T extends string> {
	value: T;
	label: string;
}

const BROWSE_ALL: BrowseType = "all";

const EMPTY_BROWSE_FILTERS: BrowseFilters = {
	type: BROWSE_ALL,
	genreId: undefined,
	decade: undefined,
};

const PAGE_SIZE = 36;
const OPTIONS_STALE_TIME = 600_000;

function useCatalogFilterOptions() {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: ["catalog", "filter-options"],
		// The browse chips render only genres and decades; the other blocks are not used here.
		queryFn: () => reelvault.catalog.getFilterOptions({ groups: ["genres", "decades"] }),
		staleTime: OPTIONS_STALE_TIME,
		enabled: ready,
	});
}

function fetchBrowsePage(filters: BrowseFilters, page: number) {
	return reelvault.metadata.getAll({
		type: filters.type === "all" ? undefined : filters.type,
		genreIds: filters.genreId,
		decade: filters.decade,
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		sortBy: "popularity",
		sortOrder: "desc",
		limit: PAGE_SIZE,
		page,
	});
}

type BrowsePage = Awaited<ReturnType<typeof fetchBrowsePage>>;

function useBrowseItems(filters: BrowseFilters) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useInfiniteQuery({
		queryKey: ["metadata", "browse", filters],
		initialPageParam: 1,
		getNextPageParam: (last: BrowsePage, allPages: BrowsePage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchBrowsePage(filters, pageParam),
		enabled: ready,
	});
}

function genreFilterValue(genreId: string | undefined): string {
	return genreId ?? BROWSE_ALL;
}

function genreIdFromFilterValue(value: string): string | undefined {
	return value === BROWSE_ALL ? undefined : value;
}

function decadeFilterValue(decade: number | undefined): string {
	return decade === undefined ? BROWSE_ALL : String(decade);
}

function decadeFromFilterValue(value: string): number | undefined {
	return value === BROWSE_ALL ? undefined : Number(value);
}

/**
 * Shared state of the browse screens: the router, server URL, filter state
 * with its chip options and value conversions, and the paged metadata query.
 * Each platform renders the options with its own chip row.
 */
export function useBrowseScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [filters, setFilters] = useState<BrowseFilters>(EMPTY_BROWSE_FILTERS);
	const catalogOptions = useCatalogFilterOptions();
	const query = useBrowseItems(filters);

	const typeOptions = useMemo<Array<BrowseFilterOption<BrowseType>>>(
		() => [
			{ value: BROWSE_ALL, label: t().browseAll() },
			{ value: "movie", label: t().browseMovies() },
			{ value: "tv_show", label: t().browseShows() },
		],
		[],
	);
	const genreOptions = useMemo<Array<BrowseFilterOption<string>>>(
		() => [
			{ value: BROWSE_ALL, label: t().browseAll() },
			...(catalogOptions.data?.genres ?? []).map((genre) => ({ value: genre.value, label: genre.label ?? genre.value })),
		],
		[catalogOptions.data?.genres],
	);
	const decadeOptions = useMemo<Array<BrowseFilterOption<string>>>(
		() => [
			{ value: BROWSE_ALL, label: t().browseAll() },
			...(catalogOptions.data?.decades ?? []).map((decade) => ({ value: String(decade), label: t().browseDecadeLabel(decade) })),
		],
		[catalogOptions.data?.decades],
	);

	const selectType = useCallback((type: BrowseType) => {
		setFilters((current) => ({ ...current, type }));
	}, []);
	const selectGenre = useCallback((value: string) => {
		setFilters((current) => ({ ...current, genreId: genreIdFromFilterValue(value) }));
	}, []);
	const selectDecade = useCallback((value: string) => {
		setFilters((current) => ({ ...current, decade: decadeFromFilterValue(value) }));
	}, []);

	return {
		router,
		serverUrl,
		query,
		optionsIsError: catalogOptions.isError,
		refetchOptions: catalogOptions.refetch,
		typeOptions,
		genreOptions,
		decadeOptions,
		typeValue: filters.type,
		genreValue: genreFilterValue(filters.genreId),
		decadeValue: decadeFilterValue(filters.decade),
		selectType,
		selectGenre,
		selectDecade,
	};
}
