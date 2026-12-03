import { useRouter } from "expo-router";
import { useServerUrl, useUpcoming } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { TvGridScreen } from "@/tv/ui/tv-grid-screen";

export default function TvUpcomingScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useUpcoming(40);
	const items = (query.data?.data ?? []).map((item) => {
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
	});

	return (
		<TvGridScreen
			title={t().upcomingTitle()}
			items={items}
			onSelect={(item) => {
				if (item.type === "movie") router.push(`/details/${item.metadataId}`);
			}}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().upcomingEmpty()}
			onBack={() => router.back()}
		/>
	);
}
