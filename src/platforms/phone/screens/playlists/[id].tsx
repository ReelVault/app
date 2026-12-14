import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import ListVideo from "lucide-react-native/icons/list-video";
import X from "lucide-react-native/icons/x";
import { StyleSheet, View } from "react-native";
import { useServerUrl } from "@/common/features/browse/hooks";
import { usePlaylist, usePlaylistItems, useRemovePlaylistItem, useReorderPlaylistItems } from "@/common/features/playlists/hooks";
import { movedPlaylistItemIds } from "@/common/features/playlists/playlist-logic";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { IconButton } from "@/platforms/phone/ui/icon-button";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

const POSTER_WIDTH = 48;
const POSTER_HEIGHT = 72;

const styles = StyleSheet.create({
	subtitle: {
		paddingBottom: spacing.sm,
	},
	listContent: {
		paddingBottom: spacing.xxl,
		gap: spacing.md,
	},
	card: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.sm,
		padding: spacing.md,
		borderRadius: radius.lg,
	},
	main: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
		minHeight: layout.touchTarget,
	},
	poster: {
		width: POSTER_WIDTH,
		height: POSTER_HEIGHT,
		borderRadius: radius.sm,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
	},
	text: {
		flex: 1,
	},
	actions: {
		flexDirection: "row",
		gap: spacing.xs,
	},
});

export default function PlaylistScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const playlistId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const { colors } = useTheme();
	const playlistQuery = usePlaylist(playlistId);
	const itemsQuery = usePlaylistItems(playlistId);
	const removeItem = useRemovePlaylistItem();
	const reorderItems = useReorderPlaylistItems();
	const playlist = playlistQuery.data;
	const items = itemsQuery.data?.data ?? [];
	const title = playlist?.name ?? name ?? t().playlistsTitle();

	const retry = (): void => {
		if (playlistQuery.isError) detach(playlistQuery.refetch());
		if (itemsQuery.isError) detach(itemsQuery.refetch());
	};

	const failed = (playlistQuery.isError && playlist === undefined && items.length === 0) || (itemsQuery.isError && items.length === 0);
	const staleError =
		!failed &&
		(staleErrorVisible({ queryFailed: playlistQuery.isError, hasData: playlist !== undefined || items.length > 0 }) ||
			staleErrorVisible({ queryFailed: itemsQuery.isError, hasData: items.length > 0 }));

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

	return (
		<Screen>
			<AppBar title={title} onBack={() => router.back()} />
			{playlist !== undefined ? (
				<View style={styles.subtitle}>
					<AppText variant="caption">{t().playlistItemsCount(playlist.itemCount)}</AppText>
				</View>
			) : null}
			{staleError ? (
				<Stack gap="sm" style={styles.subtitle}>
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={retry} />
				</Stack>
			) : null}
			<QueryState
				loading={playlistQuery.isLoading || itemsQuery.isLoading}
				failed={failed}
				onRetry={retry}
				empty={items.length === 0}
				icon={ListVideo}
				emptyTitle={t().playlistEmptyItems()}
			>
				<FlashList
					data={items}
					keyExtractor={(item) => item.id}
					contentContainerStyle={styles.listContent}
					renderItem={({ item, index }) => {
						const card = item.metadata !== undefined ? toCardItem(serverUrl, item.metadata) : undefined;
						const label = card?.title ?? item.metadataId;
						const year = card?.releaseDate?.slice(0, 4);
						const busy = removeItem.isPending || reorderItems.isPending;
						return (
							<View style={[styles.card, { backgroundColor: colors.surface }]}>
								<AppPressable style={styles.main} onPress={() => router.push(`/details/${item.metadataId}`)} accessibilityLabel={label}>
									<View style={[styles.poster, { backgroundColor: colors.surfaceElevated }]}>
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
											<ListVideo size={iconSize.md} color={colors.textMuted} />
										)}
									</View>
									<Stack gap="xs" style={styles.text}>
										<AppText variant="body" numberOfLines={2}>
											{label}
										</AppText>
										<AppText variant="caption">{item.status === "unavailable" ? t().playlistUnavailable() : (year ?? "")}</AppText>
									</Stack>
								</AppPressable>
								<View style={styles.actions}>
									<IconButton label={t().playlistMoveUp()} disabled={index === 0 || busy} onPress={() => moveItem(item.id, -1)}>
										<ChevronUp size={iconSize.md} color={colors.textPrimary} />
									</IconButton>
									<IconButton
										label={t().playlistMoveDown()}
										disabled={index === items.length - 1 || busy}
										onPress={() => moveItem(item.id, 1)}
									>
										<ChevronDown size={iconSize.md} color={colors.textPrimary} />
									</IconButton>
									<IconButton label={t().playlistRemoveItem()} disabled={busy} onPress={() => removePlaylistItem(item.id)}>
										<X size={iconSize.md} color={colors.danger} />
									</IconButton>
								</View>
							</View>
						);
					}}
				/>
			</QueryState>
		</Screen>
	);
}
