import { useLocalSearchParams, useRouter } from "expo-router";
import { useCollection, useCollectionItems, useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { metadataGridItem } from "@/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/tv/ui/tv-grid-screen";

export default function TvCollectionScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const collectionId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const collectionQuery = useCollection(collectionId);
	const collection = collectionQuery.data;
	const itemsQuery = useCollectionItems(collection?.id ?? "", collection?.sortMode);
	const items = (itemsQuery.data?.pages ?? []).flatMap((page) => page.data.map((metadata) => metadataGridItem(serverUrl, metadata)));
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
				if (itemsQuery.hasNextPage && !itemsQuery.isFetchingNextPage) detach(itemsQuery.fetchNextPage());
			}}
			onBack={() => router.back()}
		/>
	);
}
