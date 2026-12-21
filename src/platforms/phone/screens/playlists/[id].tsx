import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import ListVideo from "lucide-react-native/icons/list-video";
import X from "lucide-react-native/icons/x";
import { StyleSheet, View } from "react-native";

import { usePlaylistScreen } from "@/common/features/playlists/use-playlist-screen";
import { t } from "@/common/i18n/messages";
import { toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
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
	const { colors } = useTheme();
	const { serverUrl, playlistId, playlist, items, title, loading, failed, staleError, retry, moveItem, removePlaylistItem, busy } =
		usePlaylistScreen();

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
				loading={loading}
				failed={failed}
				onRetry={retry}
				retryResetKey={playlistId}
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
