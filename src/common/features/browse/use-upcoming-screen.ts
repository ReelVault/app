import { useServerUrl, useUpcoming } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { detach } from "@/common/lib/detach";

/**
 * Shared state of the upcoming screens: the paged query, its flattened rows
 * and the load-more / retry actions. Phone renders the rows as cards, TV as a
 * grid over the same rows.
 */
export function useUpcomingScreen() {
	const serverUrl = useServerUrl();
	const query = useUpcoming(40);
	const items = flattenPages(query.data?.pages);

	const retry = (): void => {
		detach(query.refetch());
	};

	const loadMore = (): void => {
		loadNextPage(query);
	};

	const retryMore = (): void => {
		retryLoadedPages(query);
	};

	return { serverUrl, query, items, retry, loadMore, retryMore };
}
