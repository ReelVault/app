import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useCollections, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { SEARCH_DEBOUNCE_MS } from "@/common/features/browse/search-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { resolveImageUrl } from "@/common/lib/media-images";
import { useDebouncedValue } from "@/common/lib/use-debounced-value";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

const TILE_COLUMNS = 3;

export default function TvCollectionsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [filter, setFilter] = useState("");
	const debouncedFilter = useDebouncedValue(filter, SEARCH_DEBOUNCE_MS);
	const query = useCollections(debouncedFilter);
	const collections = flattenPages(query.data?.pages);
	const items = collections.map((collection) => {
		const cover = collection.posterImages.at(0);
		return {
			id: collection.id,
			title: collection.name,
			subtitle: t().collectionItemsCount(collection.metadataCount),
			imageUrl: cover !== undefined ? resolveImageUrl(serverUrl, cover.imageId, { width: 640, cacheKey: cover.updatedAt }) : undefined,
		};
	});

	return (
		<TvGridScreen
			title={t().collectionsTitle()}
			variant="tile"
			columns={TILE_COLUMNS}
			items={items}
			header={
				<View style={{ paddingBottom: 12 }}>
					<TvAutoFocus initial>
						<TvTextField
							value={filter}
							onChangeText={setFilter}
							placeholder={t().collectionsFilterPlaceholder()}
							autoCapitalize="none"
							autoCorrect={false}
							returnKeyType="search"
							accessibilityLabel={t().collectionsFilterPlaceholder()}
						/>
					</TvAutoFocus>
				</View>
			}
			focusFirstItem={false}
			onSelect={(item) => router.push({ pathname: `/collections/${item.id}`, params: { name: item.title } })}
			loading={query.isLoading}
			retryResetKey={debouncedFilter.trim()}
			failed={query.isError && collections.length === 0}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().collectionsEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
		/>
	);
}
