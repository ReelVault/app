import type { GenreDistribution, ProfileInsights } from "@reelvault/sdk/common";

import { t } from "@/common/i18n/messages";
import { formatMinutes } from "@/common/lib/duration";
import { clampPercent } from "@/common/lib/format";

export const INSIGHTS_RANGES = ["7d", "30d", "90d", "1y", "all"] as const;
export type InsightsRange = (typeof INSIGHTS_RANGES)[number];

export const DEFAULT_INSIGHTS_RANGE: InsightsRange = "30d";

const RANGE_LABELS: Record<InsightsRange, () => string> = {
	"7d": () => t().insightsRange7d(),
	"30d": () => t().insightsRange30d(),
	"90d": () => t().insightsRange90d(),
	"1y": () => t().insightsRange1y(),
	all: () => t().insightsRangeAll(),
};

export function rangeLabel(range: InsightsRange): string {
	return RANGE_LABELS[range]();
}

export interface InsightStat {
	label: string;
	value: string;
}

type InsightsStatsInput = Pick<ProfileInsights, "totalMinutes" | "titlesWatched" | "dailyAverageMinutes" | "longestSessionMinutes">;

export function insightsStats(insights: InsightsStatsInput): InsightStat[] {
	return [
		{ label: t().insightsTotal(), value: formatMinutes(insights.totalMinutes) },
		{ label: t().insightsTitles(), value: String(insights.titlesWatched) },
		{ label: t().insightsDailyAverage(), value: formatMinutes(insights.dailyAverageMinutes) },
		{ label: t().insightsLongest(), value: formatMinutes(insights.longestSessionMinutes) },
	];
}

export function genreShare(genre: Pick<GenreDistribution, "percentage" | "minutes">): string {
	return `${Math.round(genre.percentage)}% · ${formatMinutes(genre.minutes)}`;
}

export function genreBarWidth(genre: Pick<GenreDistribution, "percentage">): string {
	return `${clampPercent(genre.percentage)}%`;
}

export interface VisibleGenresOptions {
	limit?: number;
}

// Omitting limit is the phone surface, which shows the full distribution; TV caps the list.
export function visibleGenres(genres: readonly GenreDistribution[], options: VisibleGenresOptions = {}): GenreDistribution[] {
	return options.limit === undefined ? [...genres] : genres.slice(0, options.limit);
}

// A wrapped year with nothing watched reads as absent on both surfaces.
export function visibleWrapped<T extends { titlesWatched: number }>(wrapped: T | undefined): T | undefined {
	return wrapped !== undefined && wrapped.titlesWatched !== 0 ? wrapped : undefined;
}
