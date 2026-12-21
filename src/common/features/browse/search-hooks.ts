import type { SearchResult, UniversalSearchResponse } from "@reelvault/sdk/common";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { useRouter } from "expo-router";

import { collectionListFields } from "@/common/api/queries/fields";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";

const PAGE_SIZE = 30;
export const MIN_QUERY_LENGTH = 2;
export const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_STALE_TIME = 300_000;
const SEARCH_TYPES = "movie,tv_show,person,collection,genre";

export type TitleSearchResult = SearchResult & { type: "movie" | "tv_show" };

export interface SearchResultGroups {
	titles: TitleSearchResult[];
	people: SearchResult[];
	collections: SearchResult[];
	genres: SearchResult[];
}

export function groupResults(results: readonly SearchResult[]): SearchResultGroups {
	const titles: TitleSearchResult[] = [];
	const people: SearchResult[] = [];
	const collections: SearchResult[] = [];
	const genres: SearchResult[] = [];
	for (const result of results) {
		if (result.type === "movie" || result.type === "tv_show") titles.push({ ...result, type: result.type });
		else if (result.type === "person") people.push(result);
		else if (result.type === "collection") collections.push(result);
		else if (result.type === "genre") genres.push(result);
	}
	return { titles, people, collections, genres };
}

/** The first `visibleCount` sidebar chips; a long section mounts them in pages, never all at once. */
export function sidebarWindow<T>(items: readonly T[], visibleCount: number): T[] {
	return items.slice(0, Math.max(0, visibleCount));
}

interface BrowseGenresVisibilityInput {
	genreCount: number;
	queryFailed: boolean;
}

/**
 * The browse-genres section stands while genres load and when their query failed, so a failure
 * shows its error with a retry instead of the section silently vanishing.
 */
export function browseGenresSectionVisible({ genreCount, queryFailed }: BrowseGenresVisibilityInput): boolean {
	return genreCount > 0 || queryFailed;
}

export function openSearchResult(router: ReturnType<typeof useRouter>, result: SearchResult, onOpened?: () => void): void {
	onOpened?.();
	if (result.type === "person") router.push(`/person/${result.id}`);
	else if (result.type === "collection") router.push(`/collections/${result.id}`);
	else if (result.type === "genre") router.push({ pathname: `/genres/${result.id}`, params: { name: result.title } });
}

export interface SearchEmptyState {
	hasQuery: boolean;
	loading: boolean;
	failed: boolean;
	hasCollectionMatches: boolean;
}

export function searchEmptyMessage(state: SearchEmptyState): string {
	if (!state.hasQuery) return t().searchHint();
	if (state.loading) return t().loadingGeneric();
	if (state.failed) return t().errorGeneric();
	if (state.hasCollectionMatches) return t().searchNoTitleResults();
	return t().searchNoResults();
}

function fetchSearchPage(q: string, page: number): Promise<UniversalSearchResponse> {
	return reelvault.search.get({ q, types: SEARCH_TYPES, page, limit: PAGE_SIZE });
}

export function useUniversalSearch(query: string) {
	const ready = useSessionStore((state) => state.status === "ready");
	const trimmed = query.trim();
	return useInfiniteQuery({
		queryKey: queryKeys.universalSearch(trimmed),
		initialPageParam: 1,
		getNextPageParam: (last: UniversalSearchResponse) => (last.hasMore ? last.page + 1 : undefined),
		queryFn: ({ pageParam }) => fetchSearchPage(trimmed, pageParam),
		enabled: ready && trimmed.length >= MIN_QUERY_LENGTH,
		staleTime: SEARCH_STALE_TIME,
	});
}

const COLLECTION_SEARCH_LIMIT = 20;

/** Collections matching `query` by name. Asked separately because mixed search pages are crowded out by titles. */
export function useCollectionSearch(query: string) {
	const ready = useSessionStore((state) => state.status === "ready");
	const trimmed = query.trim();
	return useQuery({
		queryKey: queryKeys.collectionSearch(trimmed),
		queryFn: () => reelvault.collections.list({ name: trimmed, limit: COLLECTION_SEARCH_LIMIT, fields: collectionListFields }),
		enabled: ready && trimmed.length >= MIN_QUERY_LENGTH,
		staleTime: SEARCH_STALE_TIME,
	});
}
