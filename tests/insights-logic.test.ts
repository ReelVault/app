import { describe, expect, mock, test } from "bun:test";

import type { GenreDistribution } from "@reelvault/sdk/common";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { DEFAULT_INSIGHTS_RANGE, INSIGHTS_RANGES, genreBarWidth, genreShare, insightsStats, rangeLabel, visibleGenres, visibleWrapped } =
	await import("../src/common/features/insights/insights-logic");

function genre(name: string): GenreDistribution {
	return { name, minutes: 60, percentage: 10 };
}

describe("INSIGHTS_RANGES", () => {
	test("lists every range in selector order, defaulting to 30 days", () => {
		expect(INSIGHTS_RANGES).toEqual(["7d", "30d", "90d", "1y", "all"]);
		expect(DEFAULT_INSIGHTS_RANGE).toBe("30d");
		expect(INSIGHTS_RANGES).toContain(DEFAULT_INSIGHTS_RANGE);
	});
});

describe("rangeLabel", () => {
	test("reads every range in the current language", () => {
		expect(rangeLabel("7d")).toBe("7 dni");
		expect(rangeLabel("30d")).toBe("30 dni");
		expect(rangeLabel("90d")).toBe("90 dni");
		expect(rangeLabel("1y")).toBe("Rok");
		expect(rangeLabel("all")).toBe("Wszystko");
	});
});

describe("insightsStats", () => {
	test("describes the four stats in display order, formatting minutes like both screens", () => {
		expect(
			insightsStats({
				totalMinutes: 150,
				titlesWatched: 12,
				dailyAverageMinutes: 45,
				longestSessionMinutes: 61,
			}),
		).toEqual([
			{ label: "Łączny czas", value: "2h 30m" },
			{ label: "Obejrzane tytuły", value: "12" },
			{ label: "Średnio dziennie", value: "45m" },
			{ label: "Najdłuższe oglądanie", value: "1h 1m" },
		]);
	});

	test("zero minutes read as 0m and zero titles as 0", () => {
		expect(
			insightsStats({ totalMinutes: 0, titlesWatched: 0, dailyAverageMinutes: 0, longestSessionMinutes: 0 }).map((stat) => stat.value),
		).toEqual(["0m", "0", "0m", "0m"]);
	});
});

describe("genreShare", () => {
	test("rounds the percentage and formats the minutes", () => {
		expect(genreShare({ percentage: 33.6, minutes: 95 })).toBe("34% · 1h 35m");
		expect(genreShare({ percentage: 33.4, minutes: 45 })).toBe("33% · 45m");
	});

	test("zero reads as 0% and 0m", () => {
		expect(genreShare({ percentage: 0, minutes: 0 })).toBe("0% · 0m");
	});
});

describe("genreBarWidth", () => {
	test("passes in-range percentages through unrounded", () => {
		expect(genreBarWidth({ percentage: 0 })).toBe("0%");
		expect(genreBarWidth({ percentage: 42.5 })).toBe("42.5%");
		expect(genreBarWidth({ percentage: 100 })).toBe("100%");
	});

	test("clamps percentages outside the range", () => {
		expect(genreBarWidth({ percentage: 150 })).toBe("100%");
		expect(genreBarWidth({ percentage: -5 })).toBe("0%");
	});
});

describe("visibleGenres", () => {
	const genres = ["Drama", "Comedy", "Sci-Fi", "Horror", "Action", "Romance", "Thriller", "Crime"].map(genre);

	test("without a limit every genre is visible, in order", () => {
		expect(visibleGenres(genres).map((item) => item.name)).toEqual(genres.map((item) => item.name));
	});

	test("a limit keeps only the first genres, like the TV surface", () => {
		expect(visibleGenres(genres, { limit: 6 }).map((item) => item.name)).toEqual([
			"Drama",
			"Comedy",
			"Sci-Fi",
			"Horror",
			"Action",
			"Romance",
		]);
	});

	test("a limit above the genre count keeps every genre", () => {
		expect(visibleGenres(genres, { limit: 20 })).toHaveLength(genres.length);
	});

	test("no genres stay no genres, with or without a limit", () => {
		expect(visibleGenres([])).toEqual([]);
		expect(visibleGenres([], { limit: 6 })).toEqual([]);
	});
});

describe("visibleWrapped", () => {
	test("an undefined wrapped reads as absent", () => {
		expect(visibleWrapped<{ titlesWatched: number }>(undefined)).toBeUndefined();
	});

	test("a wrapped year with nothing watched reads as absent", () => {
		expect(visibleWrapped({ titlesWatched: 0, year: 2026 })).toBeUndefined();
	});

	test("a wrapped year with watched titles is returned as itself", () => {
		const wrapped = { titlesWatched: 3, year: 2026 };

		expect(visibleWrapped(wrapped)).toBe(wrapped);
	});
});
