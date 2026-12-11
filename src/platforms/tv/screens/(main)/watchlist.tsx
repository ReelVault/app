import { useRouter } from "expo-router";
import { useServerUrl, useWatchlist } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function WatchlistScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useWatchlist();
	const items = (query.data ?? []).map((metadata) => metadataGridItem(serverUrl, metadata));

	return (
		<TvGridScreen
			title={t().tabMyList()}
			subtitle={t().watchlistCount(items.length)}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().watchlistEmpty()}
			withRail
		/>
	);
}
