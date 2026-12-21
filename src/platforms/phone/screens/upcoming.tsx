import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import CalendarClock from "lucide-react-native/icons/calendar-clock";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from "react-native";

import { upcomingItemLabels } from "@/common/features/browse/upcoming-logic";
import { useUpcomingScreen } from "@/common/features/browse/use-upcoming-screen";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { responsiveColumns } from "@/platforms/phone/ui/responsive";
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
	const { width, height } = useWindowDimensions();
	const numColumns = responsiveColumns(width, height, 3, 5);
	const { serverUrl, query, items, retry, loadMore, retryMore } = useUpcomingScreen();

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={retryMore} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={t().upcomingTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={retry}
				empty={items.length === 0}
				icon={CalendarClock}
				emptyTitle={t().upcomingEmpty()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<FlashList
					key={`upcoming-grid-${numColumns}`}
					data={items}
					numColumns={numColumns}
					keyExtractor={(item) => `${item.type}-${item.id}`}
					getItemType={(item) => item.type}
					contentContainerStyle={styles.list}
					onEndReachedThreshold={0.5}
					onEndReached={loadMore}
					ListFooterComponent={listFooter}
					renderItem={({ item }) => {
						const imageUrl = resolveAssetUrl(serverUrl, item.imagePath);
						const { dateLabel, episodeLabel } = upcomingItemLabels(item);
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
