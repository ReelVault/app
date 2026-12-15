import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-constants", () => ({
	default: { expoConfig: null },
	expoConfig: null,
}));

const { groupEpisodesBySeason, selectedSeasonId } = await import("@/common/features/details/details-logic");
const { DETAILS_LIST_PAGE_LIMIT, detailsSeasonEpisodesQuery, detailsSeasonsListQuery } = await import(
	"@/common/features/details/season-queries"
);

describe("details season queries", () => {
	test("seasons list reads only ids and numbers in season order, paging with a cursor", () => {
		expect(detailsSeasonsListQuery("show-1", undefined)).toEqual({
			metadataId: "show-1",
			fields: "id,seasonNumber",
			sortBy: "seasonNumber",
			sortOrder: "asc",
			limit: DETAILS_LIST_PAGE_LIMIT,
		});
		expect(detailsSeasonsListQuery("show-1", "cursor-1")).toEqual({
			metadataId: "show-1",
			fields: "id,seasonNumber",
			sortBy: "seasonNumber",
			sortOrder: "asc",
			limit: DETAILS_LIST_PAGE_LIMIT,
			cursor: "cursor-1",
		});
	});

	test("episodes are scoped to the selected season (including season 0) with the details projection", () => {
		const query = detailsSeasonEpisodesQuery("season-0", undefined);

		expect(query).toEqual({
			seasonId: "season-0",
			fields:
				"id,seasonId,episodeNumber,title,overview,imageId,episodeType,absoluteNumber,mediaFiles.id,mediaFiles.isDefault,mediaFiles.duration,preferredMediaFileId",
			include: ["mediaFiles"],
			sortBy: "episodeNumber",
			sortOrder: "asc",
			limit: DETAILS_LIST_PAGE_LIMIT,
		});
		expect(query).not.toHaveProperty("metadataId");
		expect(detailsSeasonEpisodesQuery("season-1", "cursor-2")).toMatchObject({ seasonId: "season-1", cursor: "cursor-2" });
	});
});

describe("lazy season selection", () => {
	const seasons = [
		{ id: "season-0", seasonNumber: 0 },
		{ id: "season-1", seasonNumber: 1 },
		{ id: "season-2", seasonNumber: 2 },
	];
	const seasonZeroEpisodes = [{ id: "special-1", seasonId: "season-0", episodeNumber: 1 }];
	const seasonOneEpisodes = [
		{ id: "ep-2", seasonId: "season-1", episodeNumber: 2 },
		{ id: "ep-1", seasonId: "season-1", episodeNumber: 1 },
	];

	test("uses the selected index and falls back to the first season when out of range", () => {
		expect(selectedSeasonId(seasons, 0)).toBe("season-0");
		expect(selectedSeasonId(seasons, 2)).toBe("season-2");
		expect(selectedSeasonId(seasons, 9)).toBe("season-0");
		expect(selectedSeasonId([], 0)).toBeUndefined();
	});

	test("switching to another season fetches its episodes while the first season stays loaded for the hero", () => {
		const first = selectedSeasonId(seasons, 0);
		const next = selectedSeasonId(seasons, 1);
		expect(first).toBe("season-0");
		expect(next).toBe("season-1");

		// The hook keeps the first season's episodes for the hero and merges the selected season's.
		const tree = groupEpisodesBySeason(seasons, [...seasonZeroEpisodes, ...seasonOneEpisodes]);

		expect(tree.map((season) => season.id)).toEqual(["season-0", "season-1", "season-2"]);
		expect(tree[0]?.episodes.map((episode) => episode.id)).toEqual(["special-1"]);
		// Server order within the selected season is preserved, never re-sorted.
		expect(tree[1]?.episodes.map((episode) => episode.id)).toEqual(["ep-2", "ep-1"]);
		// A season that was not opened yet stays empty until selected.
		expect(tree[2]?.episodes).toEqual([]);
	});
});
