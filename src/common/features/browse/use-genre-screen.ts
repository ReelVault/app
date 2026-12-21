import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { type GenreSort, nextGenreSort, useGenre, useGenreItems } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";

/**
 * Shared state of the genre screens: the route params, the genre and items
 * queries, the sort selection and the load-more / retry actions. Each
 * platform maps the flattened metadata rows to its own card shape and
 * renders the sort control (phone toggles on tap, TV uses chips).
 */
export function useGenreScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const genreId = typeof id === "string" ? id : "";
	const genreQuery = useGenre(genreId);
	const paramName = typeof name === "string" ? name : undefined;
	const title = paramName ?? genreQuery.data?.name ?? t().genresTitle();
	const [sort, setSort] = useState<GenreSort>("createdAt");
	const query = useGenreItems(genreId, sort);
	const metadataItems = flattenPages(query.data?.pages);

	const toggleSort = (): void => {
		setSort((current) => nextGenreSort(current));
	};

	const retry = (): void => {
		detach(query.refetch());
	};

	const retryGenre = (): void => {
		detach(genreQuery.refetch());
	};

	const loadMore = (): void => {
		loadNextPage(query);
	};

	const retryMore = (): void => {
		retryLoadedPages(query);
	};

	return {
		router,
		serverUrl,
		genreId,
		genreQuery,
		title,
		sort,
		setSort,
		toggleSort,
		query,
		metadataItems,
		retry,
		retryGenre,
		loadMore,
		retryMore,
	};
}
