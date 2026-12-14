import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import ListVideo from "lucide-react-native/icons/list-video";
import X from "lucide-react-native/icons/x";
import { FlatList, StyleSheet, View } from "react-native";
import { useServerUrl } from "@/common/features/browse/hooks";
import { usePlaylist, usePlaylistItems, useRemovePlaylistItem, useReorderPlaylistItems } from "@/common/features/playlists/hooks";
import { movedPlaylistItemIds } from "@/common/features/playlists/playlist-logic";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { showToast } from "@/common/lib/toast-store";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/platforms/tv/ui/tv-query-retry";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvBleed, tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const POSTER_WIDTH = 54;
const POSTER_HEIGHT = 80;
const ROW_GAP = 12;

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: ROW_GAP,
	},
	mainSlot: {
		flex: 1,
	},
	main: {
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
		padding: 12,
		borderRadius: tvMetrics.radius,
		backgroundColor: tvColors.surface,
	},
	poster: {
		width: POSTER_WIDTH,
		height: POSTER_HEIGHT,
		borderRadius: tvMetrics.radius,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: tvColors.surfaceElevated,
	},
	text: {
		flex: 1,
		gap: 4,
	},
	state: {
		gap: 16,
		alignItems: "flex-start",
	},
	listContent: {
		gap: ROW_GAP,
		paddingBottom: tvMetrics.safeBottom,
		paddingHorizontal: 12,
		paddingTop: 6,
	},
});

export default function TvPlaylistScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const playlistId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const playlistQuery = usePlaylist(playlistId);
	const itemsQuery = usePlaylistItems(playlistId);
	const removeItem = useRemovePlaylistItem();
	const reorderItems = useReorderPlaylistItems();
	const playlist = playlistQuery.data;
	const items = itemsQuery.data?.data ?? [];
	const title = playlist?.name ?? name ?? t().playlistsTitle();

	const moveItem = (itemId: string, direction: -1 | 1): void => {
		const itemIds = movedPlaylistItemIds(
			items.map((item) => item.id),
			itemId,
			direction,
		);
		if (itemIds === undefined) return;
		reorderItems.mutate({ playlistId, itemIds }, { onError: () => showToast(t().errorGeneric(), "error") });
	};

	const removePlaylistItem = (itemId: string): void => {
		removeItem.mutate(
			{ playlistId, itemId },
			{
				onSuccess: () => showToast(t().playlistItemRemoved(), "success"),
				onError: () => showToast(t().errorGeneric(), "error"),
			},
		);
	};

	const loading = playlistQuery.isLoading || itemsQuery.isLoading;
	const failed = (playlistQuery.isError && playlist === undefined && items.length === 0) || (itemsQuery.isError && items.length === 0);
	const showRetry = useRetryAfterFailure(loading, failed, retryResetKeyWithIdentity(serverUrl, activeProfileId, playlistId));
	const retry = (): void => {
		if (playlistQuery.isError || showRetry) detach(playlistQuery.refetch());
		if (itemsQuery.isError || showRetry) detach(itemsQuery.refetch());
	};
	const staleError =
		!failed &&
		(staleErrorVisible({ queryFailed: playlistQuery.isError, hasData: playlist !== undefined || items.length > 0 }) ||
			staleErrorVisible({ queryFailed: itemsQuery.isError, hasData: items.length > 0 }));
	const busy = removeItem.isPending || reorderItems.isPending;

	let body: React.ReactNode;
	if (showRetry) {
		body = (
			<View style={styles.state}>
				<TvText variant="body">{t().errorGeneric()}</TvText>
				<TvButton primary label={t().retryButton()} onPress={retry} />
			</View>
		);
	} else if (loading) {
		body = <TvText variant="body">{t().loadingGeneric()}</TvText>;
	} else if (items.length === 0) {
		body = <TvText variant="body">{t().playlistEmptyItems()}</TvText>;
	} else {
		body = (
			<FlatList
				removeClippedSubviews={false}
				data={items}
				keyExtractor={(item) => item.id}
				style={tvBleed.outer}
				contentContainerStyle={styles.listContent}
				renderItem={({ item, index }) => {
					const card = item.metadata !== undefined ? toCardItem(serverUrl, item.metadata) : undefined;
					const label = card?.title ?? item.metadataId;
					const year = card?.releaseDate?.slice(0, 4);
					return (
						<View style={styles.row}>
							<View style={styles.mainSlot}>
								<TvFocusable onPress={() => router.push(`/details/${item.metadataId}`)} accessibilityLabel={label}>
									<View style={styles.main}>
										<View style={styles.poster}>
											{card?.posterUrl !== undefined ? (
												<Image
													source={{ uri: card.posterUrl }}
													style={StyleSheet.absoluteFill}
													contentFit="cover"
													transition={{ duration: 150, skipOnCacheHit: "all" }}
													recyclingKey={item.metadataId}
													cachePolicy="memory-disk"
												/>
											) : (
												<ListVideo size={22} color={tvColors.textSecondary} />
											)}
										</View>
										<View style={styles.text}>
											<TvText variant="label" numberOfLines={2}>
												{label}
											</TvText>
											<TvText variant="caption">{item.status === "unavailable" ? t().playlistUnavailable() : (year ?? "")}</TvText>
										</View>
									</View>
								</TvFocusable>
							</View>
							<TvButton
								label={t().playlistMoveUp()}
								icon={ChevronUp}
								disabled={index === 0 || busy}
								onPress={() => moveItem(item.id, -1)}
							/>
							<TvButton
								label={t().playlistMoveDown()}
								icon={ChevronDown}
								disabled={index === items.length - 1 || busy}
								onPress={() => moveItem(item.id, 1)}
							/>
							<TvButton label={t().playlistRemoveItem()} icon={X} disabled={busy} onPress={() => removePlaylistItem(item.id)} />
						</View>
					);
				}}
			/>
		);
	}

	return (
		<TvPage title={title}>
			<View style={{ gap: 16, flex: 1 }}>
				{playlist !== undefined ? <TvText variant="body">{t().playlistItemsCount(playlist.itemCount)}</TvText> : null}
				{staleError ? (
					<View style={{ gap: 12, alignItems: "flex-start" }}>
						<TvText variant="body">{t().errorGeneric()}</TvText>
						<TvButton primary label={t().retryButton()} onPress={retry} />
					</View>
				) : null}
				{body}
			</View>
		</TvPage>
	);
}
