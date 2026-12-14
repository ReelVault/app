import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import CalendarClock from "lucide-react-native/icons/calendar-clock";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useServerUrl, useUpcoming } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { radius, spacing } from "@/platforms/phone/ui/tokens";

const CARD_GAP = spacing.md;

const styles = StyleSheet.create({
	list: {
		paddingBottom: spacing.xxl,
	},
	cell: {
		paddingHorizontal: CARD_GAP / 2,
		marginBottom: spacing.lg,
	},
	card: {
		gap: spacing.xs,
	},
	poster: {
		width: "100%",
		aspectRatio: 2 / 3,
		borderRadius: radius.md,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
	},
	badge: {
		position: "absolute",
		left: spacing.sm,
		bottom: spacing.sm,
		paddingHorizontal: spacing.sm,
		paddingVertical: spacing.xs,
		borderRadius: radius.sm,
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

export default function UpcomingScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const query = useUpcoming(40);
	const items = flattenPages(query.data?.pages);

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(query)} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={t().upcomingTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={CalendarClock}
				emptyTitle={t().upcomingEmpty()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<FlashList
					data={items}
					numColumns={3}
					keyExtractor={(item) => `${item.type}-${item.id}`}
					getItemType={(item) => item.type}
					contentContainerStyle={styles.list}
					onEndReachedThreshold={0.5}
					onEndReached={() => {
						loadNextPage(query);
					}}
					ListFooterComponent={listFooter}
					renderItem={({ item }) => {
						const imageUrl = resolveAssetUrl(serverUrl, item.imagePath);
						const dateLabel = item.airDate ?? (item.year !== null ? String(item.year) : undefined);
						const episodeLabel =
							item.type === "episode" && item.seasonNumber !== null && item.episodeNumber !== null
								? `S${item.seasonNumber}:E${item.episodeNumber}`
								: undefined;
						return (
							<View style={styles.cell}>
								<AppPressable
									style={styles.card}
									disabled={item.type !== "movie"}
									onPress={() => router.push(`/details/${item.id}`)}
									accessibilityRole="button"
									accessibilityLabel={item.title}
								>
									<View style={[styles.poster, { backgroundColor: colors.surfaceElevated }]}>
										{imageUrl !== undefined ? (
											<Image
												source={{ uri: imageUrl }}
												style={StyleSheet.absoluteFill}
												contentFit="cover"
												transition={{ duration: 150, skipOnCacheHit: "all" }}
												recyclingKey={`${item.type}-${item.id}`}
												cachePolicy="memory-disk"
											/>
										) : (
											<AppText variant="heading" color={colors.textMuted}>
												{item.title.charAt(0).toUpperCase()}
											</AppText>
										)}
										{episodeLabel !== undefined ? (
											<View style={[styles.badge, { backgroundColor: colors.accent }]}>
												<AppText variant="caption" color={colors.onAccent}>
													{episodeLabel}
												</AppText>
											</View>
										) : null}
									</View>
									<AppText variant="label" numberOfLines={2}>
										{item.title}
									</AppText>
									{dateLabel !== undefined ? (
										<AppText variant="caption" color={colors.accent}>
											{dateLabel}
										</AppText>
									) : null}
								</AppPressable>
							</View>
						);
					}}
				/>
			</QueryState>
		</Screen>
	);
}
