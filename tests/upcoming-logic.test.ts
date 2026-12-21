import { describe, expect, test } from "bun:test";

import { upcomingItemLabels } from "@/common/features/browse/upcoming-logic";

describe("upcomingItemLabels", () => {
	test("prefers the air date over the year", () => {
		expect(upcomingItemLabels({ type: "movie", airDate: "2026-01-02", year: 2025, seasonNumber: null, episodeNumber: null })).toEqual({
			dateLabel: "2026-01-02",
			episodeLabel: undefined,
		});
	});

	test("falls back to the year, then to no date label", () => {
		expect(upcomingItemLabels({ type: "movie", airDate: null, year: 2025, seasonNumber: null, episodeNumber: null }).dateLabel).toBe(
			"2025",
		);
		expect(
			upcomingItemLabels({ type: "movie", airDate: null, year: null, seasonNumber: null, episodeNumber: null }).dateLabel,
		).toBeUndefined();
	});

	test("labels an episode with both numbers, and nothing else", () => {
		expect(upcomingItemLabels({ type: "episode", airDate: null, year: null, seasonNumber: 2, episodeNumber: 7 }).episodeLabel).toBe(
			"S2:E7",
		);
		expect(
			upcomingItemLabels({ type: "episode", airDate: null, year: null, seasonNumber: 2, episodeNumber: null }).episodeLabel,
		).toBeUndefined();
		expect(
			upcomingItemLabels({ type: "movie", airDate: null, year: null, seasonNumber: 2, episodeNumber: 7 }).episodeLabel,
		).toBeUndefined();
	});
});
