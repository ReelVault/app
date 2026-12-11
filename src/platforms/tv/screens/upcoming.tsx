import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import { useServerUrl, useUpcoming } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function TvUpcomingScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useUpcoming(40);
	const items = useMemo(
		() =>
			(query.data?.data ?? []).map((item) => {
				const dateLabel = item.airDate ?? (item.year !== null ? String(item.year) : undefined);
				const episodeLabel =
					item.type === "episode" && item.seasonNumber !== null && item.episodeNumber !== null
						? `S${item.seasonNumber}:E${item.episodeNumber}`
						: undefined;
				const details = [episodeLabel, dateLabel].filter((part): part is string => part !== undefined);
				return {
					id: `${item.type}-${item.id}`,
					metadataId: item.id,
					type: item.type,
					title: item.title,
					subtitle: details.length > 0 ? details.join(" · ") : undefined,
					imageUrl: resolveAssetUrl(serverUrl, item.imagePath),
				};
			}),
		[query.data?.data, serverUrl],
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
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().upcomingEmpty()}
			onBack={() => router.back()}
		/>
	);
}
