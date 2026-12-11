import { useRouter } from "expo-router";
import { useCollections, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { resolveImageUrl } from "@/common/lib/media-images";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

const TILE_COLUMNS = 3;

export default function TvCollectionsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useCollections();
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
			onSelect={(item) => router.push({ pathname: `/collections/${item.id}`, params: { name: item.title } })}
			loading={query.isLoading}
			failed={query.isError && collections.length === 0}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().collectionsEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			onBack={() => router.back()}
		/>
	);
}
