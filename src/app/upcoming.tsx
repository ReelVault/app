import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import CalendarClock from "lucide-react-native/icons/calendar-clock";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { useServerUrl, useUpcoming } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const CARD_GAP = spacing.md;

const styles = StyleSheet.create({
	list: {
		paddingHorizontal: layout.screenX,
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
});

export default function UpcomingScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const query = useUpcoming(40);
	const items = query.data?.data ?? [];

	return (
		<Screen>
			<AppBar title={t().upcomingTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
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
												transition={150}
												recyclingKey={`${item.type}-${item.id}`}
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
