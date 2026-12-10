import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Activity from "lucide-react-native/icons/activity";
import type { ReactNode } from "react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { ChoiceRow } from "@/components/ui/choice-row";
import { QueryState } from "@/components/ui/query-state";
import { Row } from "@/components/ui/row";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { formatMinutes } from "@/lib/duration";
import { layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const RANGES = ["7d", "30d", "90d", "1y", "all"] as const;
type InsightsRange = (typeof RANGES)[number];

const POSTER_WIDTH = 112;

const styles = StyleSheet.create({
	wrapped: {
		padding: spacing.lg,
		borderRadius: radius.lg,
		borderWidth: layout.hairline,
	},
	content: {
		paddingBottom: spacing.xxl,
		gap: spacing.xl,
	},
	statGrid: {
		...rowStyle({ gap: "md", wrap: true }),
	},
	statCard: {
		flexBasis: "47%",
		flexGrow: 1,
		padding: spacing.lg,
		borderRadius: radius.lg,
		gap: spacing.xs,
	},
	section: {
		gap: spacing.md,
	},
	genreRow: {
		gap: spacing.xs,
	},
	genreTrack: {
		height: 8,
		borderRadius: radius.full,
		overflow: "hidden",
	},
	genreFill: {
		height: "100%",
		borderRadius: radius.full,
	},
	posterGap: {
		width: layout.cardGap,
	},
	poster: {
		width: POSTER_WIDTH,
		gap: spacing.xs,
	},
	posterImage: {
		width: POSTER_WIDTH,
		aspectRatio: 2 / 3,
		borderRadius: radius.md,
		overflow: "hidden",
	},
	pressed: {
		opacity: 0.8,
	},
});

const RANGE_LABELS: Record<InsightsRange, () => string> = {
	"7d": () => t().insightsRange7d(),
	"30d": () => t().insightsRange30d(),
	"90d": () => t().insightsRange90d(),
	"1y": () => t().insightsRange1y(),
	all: () => t().insightsRangeAll(),
};

function PosterGap(): ReactNode {
	return <View style={styles.posterGap} />;
}

function genreShare(genre: { percentage: number; minutes: number }): string {
	return `${Math.round(genre.percentage)}% · ${formatMinutes(genre.minutes)}`;
}

function StatCard({ label, value, color, background }: { label: string; value: string; color: string; background: string }): ReactNode {
	return (
		<Stack gap="xs" style={[styles.statCard, { backgroundColor: background }]}>
			<AppText variant="caption" color={color}>
				{label}
			</AppText>
			<AppText variant="heading">{value}</AppText>
		</Stack>
	);
}

function WrappedCard(): ReactNode {
	const { colors } = useTheme();
	const wrapped = useQuery({
		queryKey: ["wrapped"],
		queryFn: () => reelvault.me.getWrapped(),
		staleTime: 300_000,
	});
	const data = wrapped.data;
	if (data === undefined || data.titlesWatched === 0) return null;
	return (
		<Stack gap="sm" style={[styles.wrapped, { backgroundColor: colors.surface, borderColor: colors.border }]}>
			<AppText variant="label" color={colors.accent}>
				{t().insightsWrappedTitle(data.year)}
			</AppText>
			<AppText variant="display">{formatMinutes(data.totalMinutes)}</AppText>
			<AppText variant="body" color={colors.textMuted}>
				{t().insightsWrappedSummary(data.titlesWatched, Math.round(data.totalDays))}
			</AppText>
			{data.topMovie !== null ? <AppText variant="body">{t().insightsWrappedTopMovie(data.topMovie.title)}</AppText> : null}
		</Stack>
	);
}

export default function InsightsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { colors } = useTheme();
	const [range, setRange] = useState<InsightsRange>("30d");
	const query = useQuery({
		queryKey: ["insights", range],
		queryFn: () => reelvault.me.getInsights(range),
		staleTime: 60_000,
	});
	const insights = query.data;

	const renderBody = (): ReactNode => {
		if (insights === undefined) return null;
		const topTitles = [...insights.topMovies, ...insights.topShows].filter(
			(item, index, all) => all.findIndex((other) => other.id === item.id) === index,
		);
		return (
			<>
				<ChoiceRow
					options={RANGES.map((option) => ({ key: option, label: RANGE_LABELS[option]() }))}
					selected={range}
					onSelect={setRange}
				/>
				<Row gap="md" wrap>
					<StatCard
						label={t().insightsTotal()}
						value={formatMinutes(insights.totalMinutes)}
						color={colors.textMuted}
						background={colors.surface}
					/>
					<StatCard
						label={t().insightsTitles()}
						value={String(insights.titlesWatched)}
						color={colors.textMuted}
						background={colors.surface}
					/>
					<StatCard
						label={t().insightsDailyAverage()}
						value={formatMinutes(insights.dailyAverageMinutes)}
						color={colors.textMuted}
						background={colors.surface}
					/>
					<StatCard
						label={t().insightsLongest()}
						value={formatMinutes(insights.longestSessionMinutes)}
						color={colors.textMuted}
						background={colors.surface}
					/>
				</Row>
				{insights.topGenre !== null ? (
					<AppText variant="body" color={colors.textMuted}>
						{t().insightsTopGenre(insights.topGenre.name)}
					</AppText>
				) : null}
				{insights.genresDistribution.length > 0 ? (
					<View style={styles.section}>
						<AppText variant="heading">{t().insightsGenres()}</AppText>
						{insights.genresDistribution.map((genre) => (
							<Stack gap="xs" key={genre.name}>
								<Row justify="space-between">
									<AppText variant="label">{genre.name}</AppText>
									<AppText variant="caption">{genreShare(genre)}</AppText>
								</Row>
								<View style={[styles.genreTrack, { backgroundColor: colors.surfaceElevated }]}>
									<View
										style={[
											styles.genreFill,
											{ width: `${Math.min(100, Math.max(0, genre.percentage))}%`, backgroundColor: colors.accent },
										]}
									/>
								</View>
							</Stack>
						))}
					</View>
				) : null}
				{topTitles.length > 0 ? (
					<View style={styles.section}>
						<AppText variant="heading">{t().insightsTopTitles()}</AppText>
						<FlashList
							horizontal
							showsHorizontalScrollIndicator={false}
							ItemSeparatorComponent={PosterGap}
							data={topTitles}
							keyExtractor={(item) => item.id}
							renderItem={({ item }) => {
								const posterUrl = resolveAssetUrl(serverUrl, item.posterUrl);
								return (
									<AppPressable
										style={({ pressed }) => [styles.poster, pressed && styles.pressed]}
										onPress={() => router.push(`/details/${item.id}`)}
										accessibilityRole="button"
										accessibilityLabel={item.title}
									>
										<View style={[styles.posterImage, { backgroundColor: colors.surfaceElevated }]}>
											{posterUrl !== undefined ? (
												<Image
													source={{ uri: posterUrl }}
													style={{ width: "100%", height: "100%" }}
													contentFit="cover"
													recyclingKey={item.id}
												/>
											) : null}
										</View>
										<AppText variant="label" numberOfLines={2}>
											{item.title}
										</AppText>
										<AppText variant="caption">{formatMinutes(item.minutes)}</AppText>
									</AppPressable>
								);
							}}
						/>
					</View>
				) : null}
			</>
		);
	};

	return (
		<Screen scroll>
			<AppBar title={t().insightsTitle()} onBack={() => router.back()} />
			<View style={styles.content}>
				<WrappedCard />
				<QueryState
					loading={query.isLoading}
					failed={query.isError}
					onRetry={() => detach(query.refetch())}
					icon={Activity}
					skeleton={<SkeletonGrid rows={2} />}
				>
					{renderBody()}
				</QueryState>
			</View>
		</Screen>
	);
}
