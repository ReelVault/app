import { useLocalSearchParams, useRouter } from "expo-router";
import { useCollection, useCollectionItems, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function TvCollectionScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const collectionId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const collectionQuery = useCollection(collectionId);
	const collection = collectionQuery.data;
	const itemsQuery = useCollectionItems(collection?.id ?? "", collection?.sortMode);
	const items = flattenPages(itemsQuery.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata));
	const title = name ?? collection?.name ?? t().collectionsTitle();

	const retry = (): void => {
		if (collectionQuery.isError) detach(collectionQuery.refetch());
		if (itemsQuery.isError) detach(itemsQuery.refetch());
	};

	return (
		<TvGridScreen
			title={title}
			subtitle={collection !== undefined ? t().collectionItemsCount(collection.metadataCount) : undefined}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={collectionQuery.isLoading || itemsQuery.isLoading}
			failed={collectionQuery.isError || itemsQuery.isError}
			onRetry={retry}
			emptyMessage={t().emptyGeneric()}
			loadingMore={itemsQuery.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(itemsQuery);
			}}
			onBack={() => router.back()}
		/>
	);
}
