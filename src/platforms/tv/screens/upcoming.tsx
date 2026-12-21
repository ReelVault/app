import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";

import { upcomingItemLabels } from "@/common/features/browse/upcoming-logic";
import { useUpcomingScreen } from "@/common/features/browse/use-upcoming-screen";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function TvUpcomingScreen() {
	const router = useRouter();
	const { serverUrl, query, items: flattened, retry, loadMore, retryMore } = useUpcomingScreen();
	const items = useMemo(
		() =>
			flattened.map((item) => {
				const { dateLabel, episodeLabel } = upcomingItemLabels(item);
				const details = [episodeLabel, dateLabel].filter((part): part is string => part !== undefined);
				return {
					id: `${item.type}-${item.id}`,
					metadataId: item.id,
					type: item.type,
					title: item.title,
					subtitle: details.length > 0 ? details.join(" · ") : undefined,
					imageUrl: resolveAssetUrl(serverUrl, item.imagePath),
					disabled: item.type !== "movie",
				};
			}),
		[flattened, serverUrl],
	);
	const handleSelect = useCallback(
		(item: (typeof items)[number]) => {
			if (item.type === "movie") router.push(`/details/${item.metadataId}`);
		},
		[router],
	);

	return (
		<TvGridScreen
			title={t().upcomingTitle()}
			items={items}
			onSelect={handleSelect}
			loading={query.isLoading}
			loadingMore={query.isFetchingNextPage}
			onEndReached={loadMore}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={retryMore}
			failed={query.isError}
			onRetry={retry}
			emptyMessage={t().upcomingEmpty()}
		/>
	);
}
