import type { SearchResult } from "@reelvault/sdk/common";
import { useInfiniteQuery } from "@tanstack/react-query";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";

const PAGE_SIZE = 30;
const MIN_QUERY_LENGTH = 2;
const SEARCH_STALE_TIME = 300_000;
const SEARCH_TYPES = "movie,tv_show,person,collection,genre";

interface SearchPage {
	data: SearchResult[];
	page: number;
	total: number;
	hasMore: boolean;
}

async function fetchSearchPage(q: string, page: number): Promise<SearchPage> {
	const response = await reelvault.search.get({ q, types: SEARCH_TYPES, page, limit: PAGE_SIZE });
	return { data: response.data, page: response.page, total: response.total, hasMore: response.hasMore };
}

export function useUniversalSearch(query: string) {
	const trimmed = query.trim();
	return useInfiniteQuery({
		queryKey: queryKeys.universalSearch(trimmed),
		initialPageParam: 1,
		getNextPageParam: (last: SearchPage) => (last.hasMore ? last.page + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchSearchPage(trimmed, pageParam),
		enabled: trimmed.length >= MIN_QUERY_LENGTH,
		staleTime: SEARCH_STALE_TIME,
	});
}
