import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { useCollection, useCollectionItems, useCollectionPreview, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { headerFailureVisible } from "@/common/lib/stale-error";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";
import { TvText } from "@/platforms/tv/ui/tv-text";

export default function TvCollectionScreen() {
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
	const items = flattenPages(itemsQuery.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata));
	const title = name ?? collection?.name ?? t().collectionsTitle();

	const retry = (): void => {
		if (collectionQuery.isError) detach(collectionQuery.refetch());
		if (itemsQuery.isError) detach(itemsQuery.refetch());
	};

	const failed = (collectionQuery.isError && collection === undefined && items.length === 0) || (itemsQuery.isError && items.length === 0);
	const collectionStale =
		!failed &&
		headerFailureVisible({ queryFailed: collectionQuery.isError, hasHeaderData: collection !== undefined, itemCount: items.length });

	return (
		<TvGridScreen
			title={title}
			subtitle={collection !== undefined && metadataCount !== undefined ? t().collectionItemsCount(metadataCount) : undefined}
			header={
				collectionStale ? (
					<View style={{ gap: tvMetrics.gap, alignItems: "flex-start", paddingBottom: tvMetrics.gap }}>
						<TvText variant="caption" color={tvColors.danger}>
							{t().errorGeneric()}
						</TvText>
						<TvButton label={t().retryButton()} onPress={() => detach(collectionQuery.refetch())} />
					</View>
				) : undefined
			}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={collectionQuery.isLoading || itemsQuery.isLoading}
			failed={failed}
			onRetry={retry}
			retryResetKey={`${collectionId}|${sortMode ?? ""}`}
			emptyMessage={t().emptyGeneric()}
			loadingMore={itemsQuery.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(itemsQuery);
			}}
			moreFailed={itemsQuery.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(itemsQuery)}
		/>
	);
}
