import { useRouter } from "expo-router";
import { useCollections, useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl } from "@/lib/media-images";
import { TvGridScreen } from "@/tv/ui/tv-grid-screen";

const TILE_COLUMNS = 3;

export default function TvCollectionsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useCollections();
	const collections = (query.data?.pages ?? []).flatMap((page) => page.data);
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
				if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
			}}
			onBack={() => router.back()}
		/>
	);
}
