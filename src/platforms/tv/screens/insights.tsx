import type { GenreDistribution } from "@reelvault/sdk/common";
import { useState } from "react";
import { ScrollView, View } from "react-native";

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
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { tvBleed, tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvText } from "@/platforms/tv/ui/tv-text";

const RANGE_COLUMN_WIDTH = tvSize(280);
const STAT_GRID_GAP = tvSize(16);
const GENRE_BAR_HEIGHT = tvSize(10);
const GENRE_LIMIT = 6;

function StatCard({ label, value }: { label: string; value: string }) {
	return (
		<View
			style={{ flexBasis: "47%", flexGrow: 1, gap: 6, padding: 20, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}
		>
			<TvText variant="hero" accessibilityRole="header" numberOfLines={1}>
				{value}
			</TvText>
			<TvText variant="caption">{label}</TvText>
		</View>
	);
}

function GenreBar({ genre }: { genre: GenreDistribution }) {
	return (
		<View style={{ gap: 6 }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
				<TvText variant="label" numberOfLines={1} style={{ flex: 1 }}>
					{genre.name}
				</TvText>
				<TvText variant="caption">{genreShare(genre)}</TvText>
			</View>
			<View
				style={{
					height: GENRE_BAR_HEIGHT,
					borderRadius: GENRE_BAR_HEIGHT / 2,
					overflow: "hidden",
					backgroundColor: tvColors.surfaceElevated,
				}}
			>
				<View style={{ height: "100%", width: genreBarWidth(genre), backgroundColor: tvColors.accent }} />
			</View>
		</View>
	);
}

function WrappedSummary() {
	const wrapped = useWrappedInsights();
	const data = visibleWrapped(wrapped.data);
	if (data === undefined) {
		if (!wrapped.isError) return null;
		return (
			<View style={{ gap: 12, alignItems: "flex-start" }}>
				<TvText variant="caption" color={tvColors.danger}>
					{t().errorGeneric()}
				</TvText>
				<TvButton label={t().retryButton()} onPress={() => detach(wrapped.refetch())} />
			</View>
		);
	}
	return (
		<View style={{ gap: 6 }}>
			<TvText variant="label" color={tvColors.accent}>
				{t().insightsWrappedTitle(data.year)}
			</TvText>
			<TvText variant="body">{t().insightsWrappedSummary(data.titlesWatched, Math.round(data.totalDays))}</TvText>
			{data.topMovie !== null ? <TvText variant="caption">{t().insightsWrappedTopMovie(data.topMovie.title)}</TvText> : null}
			{staleErrorVisible({ queryFailed: wrapped.isError, hasData: true }) ? (
				<>
					<TvText variant="caption" color={tvColors.danger}>
						{t().errorGeneric()}
					</TvText>
					<TvButton label={t().retryButton()} onPress={() => detach(wrapped.refetch())} />
				</>
			) : null}
		</View>
	);
}

export default function TvInsightsScreen() {
	const [range, setRange] = useState<InsightsRange>(DEFAULT_INSIGHTS_RANGE);
	const query = useInsights(range);
	const insights = query.data;

	const renderStats = () => {
		if (query.isError && insights === undefined) {
			return (
				<View style={{ gap: 12, alignItems: "flex-start" }}>
					<TvText variant="body">{t().errorGeneric()}</TvText>
					<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
				</View>
			);
		}
		if (insights === undefined) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		const stats = insightsStats(insights);
		const genres = visibleGenres(insights.genresDistribution, { limit: GENRE_LIMIT });
		return (
			<>
				{staleErrorVisible({ queryFailed: query.isError, hasData: true }) ? (
					<View style={{ gap: 12, alignItems: "flex-start" }}>
						<TvText variant="body">{t().errorGeneric()}</TvText>
						<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
					</View>
				) : null}
				<View style={{ flexDirection: "row", flexWrap: "wrap", gap: STAT_GRID_GAP }}>
					{stats.map((stat) => (
						<StatCard key={stat.label} label={stat.label} value={stat.value} />
					))}
				</View>
				{insights.topGenre !== null ? <TvText variant="body">{t().insightsTopGenre(insights.topGenre.name)}</TvText> : null}
				{genres.length > 0 ? (
					<View style={{ gap: tvMetrics.rowGap }}>
						<TvText variant="heading" accessibilityRole="header">
							{t().insightsGenres()}
						</TvText>
						{genres.map((genre) => (
							<GenreBar key={genre.name} genre={genre} />
						))}
					</View>
				) : null}
			</>
		);
	};

	return (
		<TvPage title={t().insightsTitle()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<View style={{ width: RANGE_COLUMN_WIDTH, gap: 8 }}>
					{INSIGHTS_RANGES.map((option) => (
						<TvListRow key={option} label={rangeLabel(option)} selected={option === range} onPress={() => setRange(option)} />
					))}
				</View>
				<ScrollView style={[{ flex: 1 }, tvBleed.outer]} contentContainerStyle={[tvBleed.inner, { gap: 20, paddingBottom: 24 }]}>
					<WrappedSummary />
					{renderStats()}
				</ScrollView>
			</View>
		</TvPage>
	);
}
