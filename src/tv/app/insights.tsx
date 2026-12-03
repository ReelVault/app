import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { formatMinutes } from "@/lib/duration";
import { TvButton } from "@/tv/ui/tv-button";
import { TvListRow } from "@/tv/ui/tv-list-row";
import { TvPage } from "@/tv/ui/tv-page";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const RANGES = ["7d", "30d", "90d", "1y", "all"] as const;
type InsightsRange = (typeof RANGES)[number];

const RANGE_LABELS: Record<InsightsRange, () => string> = {
	"7d": () => t().insightsRange7d(),
	"30d": () => t().insightsRange30d(),
	"90d": () => t().insightsRange90d(),
	"1y": () => t().insightsRange1y(),
	all: () => t().insightsRangeAll(),
};

const RANGE_COLUMN_WIDTH = 280;
const STAT_GRID_GAP = 16;
const GENRE_BAR_HEIGHT = 10;
const GENRE_LIMIT = 6;

function clampPercent(percentage: number): number {
	return Math.min(100, Math.max(0, percentage));
}

function StatCard({ label, value }: { label: string; value: string }) {
	return (
		<View
			style={{ flexBasis: "47%", flexGrow: 1, gap: 6, padding: 20, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}
		>
			<TvText variant="hero" numberOfLines={1}>
				{value}
			</TvText>
			<TvText variant="caption">{label}</TvText>
		</View>
	);
}

function genreShare(percentage: number, minutes: number): string {
	return `${Math.round(percentage)}% · ${formatMinutes(minutes)}`;
}

function GenreBar({ name, percentage, minutes }: { name: string; percentage: number; minutes: number }) {
	return (
		<View style={{ gap: 6 }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
				<TvText variant="label" numberOfLines={1} style={{ flex: 1 }}>
					{name}
				</TvText>
				<TvText variant="caption">{genreShare(percentage, minutes)}</TvText>
			</View>
			<View
				style={{
					height: GENRE_BAR_HEIGHT,
					borderRadius: GENRE_BAR_HEIGHT / 2,
					overflow: "hidden",
					backgroundColor: tvColors.surfaceElevated,
				}}
			>
				<View style={{ height: "100%", width: `${clampPercent(percentage)}%`, backgroundColor: tvColors.accent }} />
			</View>
		</View>
	);
}

function WrappedSummary() {
	const wrapped = useQuery({
		queryKey: ["wrapped"],
		queryFn: () => reelvault.me.getWrapped(),
		staleTime: 300_000,
	});
	const data = wrapped.data;
	if (data === undefined || data.titlesWatched === 0) return null;
	return (
		<View style={{ gap: 6 }}>
			<TvText variant="label" color={tvColors.accent}>
				{t().insightsWrappedTitle(data.year)}
			</TvText>
			<TvText variant="body">{t().insightsWrappedSummary(data.titlesWatched, Math.round(data.totalDays))}</TvText>
			{data.topMovie !== null ? <TvText variant="caption">{t().insightsWrappedTopMovie(data.topMovie.title)}</TvText> : null}
		</View>
	);
}

export default function TvInsightsScreen() {
	const router = useRouter();
	const [range, setRange] = useState<InsightsRange>("30d");
	const query = useQuery({
		queryKey: ["insights", range],
		queryFn: () => reelvault.me.getInsights(range),
		staleTime: 60_000,
	});
	const insights = query.data;

	const renderStats = () => {
		if (query.isError) {
			return (
				<View style={{ gap: 12, alignItems: "flex-start" }}>
					<TvText variant="body">{t().errorGeneric()}</TvText>
					<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
				</View>
			);
		}
		if (insights === undefined) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		return (
			<>
				<View style={{ flexDirection: "row", flexWrap: "wrap", gap: STAT_GRID_GAP }}>
					<StatCard label={t().insightsTotal()} value={formatMinutes(insights.totalMinutes)} />
					<StatCard label={t().insightsTitles()} value={String(insights.titlesWatched)} />
					<StatCard label={t().insightsDailyAverage()} value={formatMinutes(insights.dailyAverageMinutes)} />
					<StatCard label={t().insightsLongest()} value={formatMinutes(insights.longestSessionMinutes)} />
				</View>
				{insights.topGenre !== null ? <TvText variant="body">{t().insightsTopGenre(insights.topGenre.name)}</TvText> : null}
				{insights.genresDistribution.length > 0 ? (
					<View style={{ gap: tvMetrics.rowGap }}>
						<TvText variant="heading">{t().insightsGenres()}</TvText>
						{insights.genresDistribution.slice(0, GENRE_LIMIT).map((genre) => (
							<GenreBar key={genre.name} name={genre.name} percentage={genre.percentage} minutes={genre.minutes} />
						))}
					</View>
				) : null}
			</>
		);
	};

	return (
		<TvPage title={t().insightsTitle()} onBack={() => router.back()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<View style={{ width: RANGE_COLUMN_WIDTH, gap: 8 }}>
					{RANGES.map((option) => (
						<TvListRow key={option} label={RANGE_LABELS[option]()} selected={option === range} onPress={() => setRange(option)} />
					))}
				</View>
				<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 20, paddingBottom: 24 }}>
					<WrappedSummary />
					{renderStats()}
				</ScrollView>
			</View>
		</TvPage>
	);
}
