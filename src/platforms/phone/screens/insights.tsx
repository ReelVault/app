import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Activity from "lucide-react-native/icons/activity";
import type { ReactNode } from "react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import {
	DEFAULT_INSIGHTS_RANGE,
	genreBarWidth,
	genreShare,
	INSIGHTS_RANGES,
	type InsightsRange,
	insightsStats,
	rangeLabel,
	visibleGenres,
	visibleWrapped,
} from "@/common/features/insights/insights-logic";
import { useInsights, useWrappedInsights } from "@/common/features/insights/use-insights";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { formatMinutes } from "@/common/lib/duration";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ChoiceRow } from "@/platforms/phone/ui/choice-row";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";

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

function PosterGap(): ReactNode {
	return <View style={styles.posterGap} />;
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
	const wrapped = useWrappedInsights();
	const data = visibleWrapped(wrapped.data);
	if (data === undefined) {
		if (!wrapped.isError) return null;
		return (
			<Stack gap="sm" style={[styles.wrapped, { backgroundColor: colors.surface, borderColor: colors.border }]}>
				<AppText variant="error">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(wrapped.refetch())} />
			</Stack>
		);
	}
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
			{staleErrorVisible({ queryFailed: wrapped.isError, hasData: true }) ? (
				<>
					<AppText variant="error">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(wrapped.refetch())} />
				</>
			) : null}
		</Stack>
	);
}

export default function InsightsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { colors } = useTheme();
	const [range, setRange] = useState<InsightsRange>(DEFAULT_INSIGHTS_RANGE);
	const query = useInsights(range);
	const insights = query.data;

	const renderBody = (): ReactNode => {
		if (insights === undefined) return null;
		const topTitles = [...insights.topMovies, ...insights.topShows].filter(
			(item, index, all) => all.findIndex((other) => other.id === item.id) === index,
		);
		const stats = insightsStats(insights);
		const genres = visibleGenres(insights.genresDistribution);
		return (
			<>
				{staleErrorVisible({ queryFailed: query.isError, hasData: true }) ? (
					<Stack gap="sm">
						<AppText variant="caption">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
					</Stack>
				) : null}
				<Row gap="md" wrap>
					{stats.map((stat) => (
						<StatCard key={stat.label} label={stat.label} value={stat.value} color={colors.textMuted} background={colors.surface} />
					))}
				</Row>
				{insights.topGenre !== null ? (
					<AppText variant="body" color={colors.textMuted}>
						{t().insightsTopGenre(insights.topGenre.name)}
					</AppText>
				) : null}
				{genres.length > 0 ? (
					<View style={styles.section}>
						<AppText variant="heading">{t().insightsGenres()}</AppText>
						{genres.map((genre) => (
							<Stack gap="xs" key={genre.name}>
								<Row justify="space-between">
									<AppText variant="label">{genre.name}</AppText>
									<AppText variant="caption">{genreShare(genre)}</AppText>
								</Row>
								<View style={[styles.genreTrack, { backgroundColor: colors.surfaceElevated }]}>
									<View style={[styles.genreFill, { width: genreBarWidth(genre), backgroundColor: colors.accent }]} />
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
													cachePolicy="memory-disk"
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
				<ChoiceRow
					options={INSIGHTS_RANGES.map((option) => ({ key: option, label: rangeLabel(option) }))}
					selected={range}
					onSelect={setRange}
				/>
				<QueryState
					loading={query.isLoading}
					failed={query.isError && insights === undefined}
					onRetry={() => detach(query.refetch())}
					retryResetKey={range}
					icon={Activity}
					skeleton={<SkeletonGrid rows={2} />}
				>
					{renderBody()}
				</QueryState>
			</View>
		</Screen>
	);
}
