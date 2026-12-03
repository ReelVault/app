import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useServerUrl } from "@/features/browse/hooks";
import { useClearWatchedHistory, useWatchedHistory } from "@/features/settings/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl } from "@/lib/media-images";
import { TvButton } from "@/tv/ui/tv-button";
import { TvGridScreen } from "@/tv/ui/tv-grid-screen";
import { TvText } from "@/tv/ui/tv-text";

const TILE_COLUMNS = 3;
const THUMB_WIDTH = 480;

const styles = StyleSheet.create({
	header: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "center",
		gap: 12,
		paddingBottom: 12,
	},
	confirm: {
		gap: 8,
	},
});

export default function TvHistoryScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { name } = useLocalSearchParams<{ name?: string }>();
	const query = useWatchedHistory();
	const clearHistory = useClearWatchedHistory();
	const [clearArmed, setClearArmed] = useState(false);
	const rows = (query.data?.pages ?? []).flatMap((page) => page.data);
	const items = rows.map((entry) => {
		const thumbId = entry.episode?.imageId ?? entry.backdrop?.id ?? null;
		const watched = new Date(entry.watchedAt).toLocaleDateString();
		const episodeLabel = entry.episode ? t().detailsEpisodeLabel(entry.episode.episodeNumber, entry.episode.title) : undefined;
		return {
			id: entry.id,
			metadataId: entry.metadata.id,
			title: entry.metadata.title,
			subtitle: episodeLabel !== undefined ? `${episodeLabel} · ${watched}` : watched,
			imageUrl:
				thumbId !== null
					? resolveImageUrl(serverUrl, thumbId, { width: THUMB_WIDTH, cacheKey: entry.backdrop?.updatedAt ?? undefined })
					: undefined,
		};
	});
	const title = typeof name === "string" && name.length > 0 ? name : t().settingsHistory();

	const header = (
		<View style={styles.header}>
			{clearArmed ? (
				<View style={styles.confirm}>
					<TvText variant="heading">{t().historyClearTitle()}</TvText>
					<TvText variant="body">{t().historyClearMessage()}</TvText>
					<View style={styles.header}>
						<TvButton
							label={t().historyClear()}
							primary
							onPress={() => {
								clearHistory.mutate(undefined, { onSettled: () => setClearArmed(false) });
							}}
						/>
						<TvButton label={t().confirmCancel()} onPress={() => setClearArmed(false)} />
					</View>
				</View>
			) : (
				<TvButton label={t().historyClear()} onPress={() => setClearArmed(true)} />
			)}
			{clearHistory.isError ? <TvText variant="caption">{t().errorGeneric()}</TvText> : null}
		</View>
	);

	return (
		<TvGridScreen
			title={title}
			variant="tile"
			columns={TILE_COLUMNS}
			items={items}
			header={header}
			onSelect={(item) => router.push(`/details/${item.metadataId}`)}
			loading={query.isLoading}
			failed={query.isError && items.length === 0}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().historyEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
			}}
			onBack={() => router.back()}
		/>
	);
}
