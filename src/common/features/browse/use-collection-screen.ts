import { useLocalSearchParams, useRouter } from "expo-router";

import { useCollection, useCollectionItems, useCollectionPreview, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { collectionScreenState } from "@/common/lib/stale-error";

/**
 * Shared state of the collection screens: the route params, the collection
 * and preview queries, the paged items query and the retry / load-more
 * actions. The items query starts as soon as the cached list row or the
 * by-id query supplies a sort mode; a cold deep link keeps waiting for
 * by-id. Each platform maps the flattened metadata rows to its own card
 * shape and renders its own header (phone hero, TV subtitle).
 */
export function useCollectionScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const collectionId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const collectionQuery = useCollection(collectionId);
	const collection = collectionQuery.data;
	const preview = useCollectionPreview(collectionId);
	const sortMode = collection?.sortMode ?? preview?.sortMode;
	const itemsQuery = useCollectionItems(preview !== undefined || collection !== undefined ? collectionId : "", sortMode);
	const metadataCount = preview?.metadataCount ?? itemsQuery.data?.pages[0]?.total ?? undefined;
	const metadataItems = flattenPages(itemsQuery.data?.pages);
	const paramName = typeof name === "string" ? name : undefined;
	const title = paramName ?? collection?.name ?? t().collectionsTitle();
	const { failed, collectionStale } = collectionScreenState({
		headerFailed: collectionQuery.isError,
		hasHeaderData: collection !== undefined,
		itemsFailed: itemsQuery.isError,
		itemCount: metadataItems.length,
	});

	const retry = (): void => {
		if (collectionQuery.isError) detach(collectionQuery.refetch());
		if (itemsQuery.isError) detach(itemsQuery.refetch());
	};

	const retryCollection = (): void => {
		detach(collectionQuery.refetch());
	};

	const loadMore = (): void => {
		loadNextPage(itemsQuery);
	};

	const retryMore = (): void => {
		retryLoadedPages(itemsQuery);
	};

	return {
		router,
		serverUrl,
		collectionId,
		collectionQuery,
		collection,
		itemsQuery,
		sortMode,
		metadataCount,
		metadataItems,
		heroPoster: preview?.posterImages.at(0),
		title,
		failed,
		collectionStale,
		retry,
		retryCollection,
		loadMore,
		retryMore,
	};
}
