import { useRouter } from "expo-router";

import { useServerUrl, useWatchlist } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function WatchlistScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useWatchlist();
	const items = flattenPages(query.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata));
	const total = query.data?.pages[0]?.total ?? items.length;

	return (
		<TvGridScreen
			title={t().tabMyList()}
			subtitle={t().watchlistCount(total)}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={query.isLoading}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().watchlistEmpty()}
			emptyAction={{ label: t().tabHome(), onPress: () => router.replace("/(main)/home") }}
		/>
	);
}
