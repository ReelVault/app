import { View } from "react-native";

import { useCollectionScreen } from "@/common/features/browse/use-collection-screen";
import { t } from "@/common/i18n/messages";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";
import { TvText } from "@/platforms/tv/ui/tv-text";

export default function TvCollectionScreen() {
	const {
		router,
		serverUrl,
		collectionId,
		collectionQuery,
		collection,
		itemsQuery,
		sortMode,
		metadataCount,
		metadataItems,
		title,
		failed,
		collectionStale,
		retry,
		retryCollection,
		loadMore,
		retryMore,
	} = useCollectionScreen();
	const items = metadataItems.map((metadata) => metadataGridItem(serverUrl, metadata));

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
						<TvButton label={t().retryButton()} onPress={retryCollection} />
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
			onEndReached={loadMore}
			moreFailed={itemsQuery.isError && items.length > 0}
			onRetryMore={retryMore}
		/>
	);
}
