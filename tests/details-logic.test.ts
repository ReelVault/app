import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-constants", () => ({
	default: { expoConfig: null },
	expoConfig: null,
}));

const {
	episodeWindow,
	groupEpisodesBySeason,
	playbackLoadFailure,
	preferredPlayableFile,
	resolvePlayTarget,
	titleActionGates,
	watchedToggleModel,
} = await import("@/common/features/details/details-logic");

const episodes = Array.from({ length: 100 }, (_unused, index) => index + 1);

describe("episodeWindow", () => {
	test("shows only the first page of a long season", () => {
		expect(episodeWindow(episodes, 15)).toEqual(episodes.slice(0, 15));
	});

	test("grows by pages instead of mounting the whole season at once", () => {
		expect(episodeWindow(episodes, 40)).toHaveLength(40);
		expect(episodeWindow(episodes, 40).at(-1)).toBe(40);
	});

	test("stops at the season length and tolerates a zero or negative count", () => {
		expect(episodeWindow(episodes, 10_000)).toEqual(episodes);
		expect(episodeWindow([], 15)).toEqual([]);
		expect(episodeWindow(episodes, 0)).toEqual([]);
		expect(episodeWindow(episodes, -5)).toEqual([]);
	});
});

describe("groupEpisodesBySeason", () => {
	// Server-applied profile order (e.g. manual) need not match episodeNumber; grouping preserves it.
	const serverSeasons = [{ id: "season-1" }, { id: "season-2" }, { id: "season-3" }];
	const serverEpisodes = [
		{ id: "ep-a", seasonId: "season-1", episodeNumber: 3 },
		{ id: "ep-b", seasonId: "season-2", episodeNumber: 2 },
		{ id: "ep-c", seasonId: "season-1", episodeNumber: 1 },
		{ id: "ep-d", seasonId: "season-1", episodeNumber: 2 },
		{ id: "ep-e", seasonId: "season-2", episodeNumber: 1 },
	];

	test("preserves the server order of seasons and of episodes within each season", () => {
		const grouped = groupEpisodesBySeason(serverSeasons, serverEpisodes);
		expect(grouped.map((season) => season.id)).toEqual(["season-1", "season-2", "season-3"]);
		expect(grouped[0]?.episodes.map((episode) => episode.id)).toEqual(["ep-a", "ep-c", "ep-d"]);
		expect(grouped[1]?.episodes.map((episode) => episode.id)).toEqual(["ep-b", "ep-e"]);
		// A season the server sent without episodes stays empty instead of vanishing.
		expect(grouped[2]?.episodes).toEqual([]);
	});

	test("keeps exactly the episodes the server sent: hidden specials stay absent, orphans unattached", () => {
		// The server filters hidden specials out of the scoped read, so the input has none to group.
		const grouped = groupEpisodesBySeason(serverSeasons, serverEpisodes);
		const groupedIds = grouped.flatMap((season) => season.episodes.map((episode) => episode.id));
		expect(groupedIds.toSorted()).toEqual(serverEpisodes.map((episode) => episode.id).toSorted());
		expect(groupedIds).toHaveLength(serverEpisodes.length);

		const withOrphan = groupEpisodesBySeason(serverSeasons, [
			...serverEpisodes,
			{ id: "ep-orphan", seasonId: "season-missing", episodeNumber: 9 },
		]);
		expect(withOrphan.flatMap((season) => season.episodes.map((episode) => episode.id))).not.toContain("ep-orphan");

		expect(groupEpisodesBySeason([], serverEpisodes)).toEqual([]);
		expect(groupEpisodesBySeason(serverSeasons, [])).toEqual(serverSeasons.map((season) => ({ ...season, episodes: [] })));
	});
});

describe("playbackLoadFailure", () => {
	test("a failed playback query explains a disabled Play", () => {
		expect(playbackLoadFailure(true, true, false)).toBe("blocked");
		expect(playbackLoadFailure(true, false, true)).toBe("blocked");
	});

	test("a failed playback query warns about stale data when Play stays enabled", () => {
		expect(playbackLoadFailure(false, true, false)).toBe("stale");
		expect(playbackLoadFailure(false, false, true)).toBe("stale");
		expect(playbackLoadFailure(false, true, true)).toBe("stale");
	});

	test("healthy queries need no explanation, whatever the Play state", () => {
		expect(playbackLoadFailure(true, false, false)).toBeNull();
		expect(playbackLoadFailure(false, false, false)).toBeNull();
	});
});

const files = [
	{ id: "file-1", isDefault: false, duration: 100 },
	{ id: "file-2", isDefault: true, duration: 200 },
	{ id: "file-3", isDefault: false, duration: 300 },
];

describe("preferredPlayableFile", () => {
	test("selects the server-preferred file ahead of a local default file", () => {
		expect(preferredPlayableFile(files, "file-3")).toBe(files[2]);
		expect(preferredPlayableFile(files, "file-1")).toBe(files[0]);
	});

	test("treats a null server preference as no playable file instead of guessing", () => {
		expect(preferredPlayableFile(files, null)).toBeUndefined();
		expect(preferredPlayableFile([], null)).toBeUndefined();
	});

	test("returns no file when the server-preferred id is not among the projected files", () => {
		expect(preferredPlayableFile(files, "file-missing")).toBeUndefined();
	});

	test("falls back to the default, then the first file, only when the server field is absent", () => {
		expect(preferredPlayableFile(files, undefined)).toBe(files[1]);
		expect(
			preferredPlayableFile(
				files.filter((file) => !file.isDefault),
				undefined,
			),
		).toBe(files[0]);
		expect(preferredPlayableFile([], undefined)).toBeUndefined();
	});
});

describe("resolvePlayTarget", () => {
	test("keeps play disabled while the smart-play suggestion has not landed", () => {
		expect(resolvePlayTarget(files, "file-3", undefined)).toEqual({ mediaFileId: undefined, resumeFileId: undefined });
	});

	test("lets the smart-play suggestion win over the episode preferred file", () => {
		expect(resolvePlayTarget(files, "file-1", { type: "continue", mediaFileId: "file-3", resumePositionSeconds: 42 })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: "file-3",
		});
	});

	test("reads the Resume label from the server resume position when present", () => {
		expect(resolvePlayTarget(files, undefined, { type: "continue", mediaFileId: "file-3", resumePositionSeconds: null })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: undefined,
		});
		expect(resolvePlayTarget(files, undefined, { type: "next_episode", mediaFileId: "file-3", resumePositionSeconds: 0 })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: undefined,
		});
		expect(resolvePlayTarget(files, undefined, { type: "next_episode", mediaFileId: "file-3", resumePositionSeconds: 12 })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: "file-3",
		});
	});

	test("does not claim the Resume label when the server resume position is absent, whatever the suggestion type", () => {
		// 1.7 contract (D-14): the server always resolves `resumePositionSeconds`
		// (number, or null = start over) on suggestions. Absent is unresolved —
		// the player starts from the beginning, so the label must not claim a
		// resume from the suggestion type alone.
		expect(resolvePlayTarget(files, undefined, { type: "continue", mediaFileId: "file-3" })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: undefined,
		});
		expect(resolvePlayTarget(files, undefined, { type: "next_episode", mediaFileId: "file-3" })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: undefined,
		});
		expect(resolvePlayTarget(files, undefined, { type: "new", mediaFileId: "file-3" })).toEqual({
			mediaFileId: "file-3",
			resumeFileId: undefined,
		});
	});

	test("uses the episode preferred file when there is no suggestion", () => {
		expect(resolvePlayTarget(files, "file-3", null)).toEqual({ mediaFileId: "file-3", resumeFileId: undefined });
	});

	test("does not guess a file when the server resolves no suggestion and no preferred file", () => {
		expect(resolvePlayTarget(files, null, null)).toEqual({ mediaFileId: undefined, resumeFileId: undefined });
		// A movie has no episode preferred field: a null suggestion must not revive the old local default-file fallback.
		expect(resolvePlayTarget(files, undefined, null)).toEqual({ mediaFileId: undefined, resumeFileId: undefined });
	});
});

describe("watchedToggleModel", () => {
	test("a series with one of several episodes watched offers mark-all instead of a destructive unmark", () => {
		// Server aggregate: 1 of N episodes watched is in_progress, never "watched".
		expect(watchedToggleModel("in_progress", true)).toEqual({
			active: false,
			intent: "mark",
			labelKey: "detailsMarkAllWatched",
		});
	});

	test("a fully watched title offers unmark", () => {
		expect(watchedToggleModel("watched", true)).toEqual({
			active: true,
			intent: "unmark",
			labelKey: "detailsUnwatchAction",
		});
		expect(watchedToggleModel("watched", false)).toEqual({
			active: true,
			intent: "unmark",
			labelKey: "detailsUnwatchAction",
		});
	});

	test("an unwatched title and an in-progress movie offer marking watched", () => {
		expect(watchedToggleModel("unwatched", false)).toEqual({
			active: false,
			intent: "mark",
			labelKey: "detailsWatchedAction",
		});
		expect(watchedToggleModel("in_progress", false)).toEqual({
			active: false,
			intent: "mark",
			labelKey: "detailsWatchedAction",
		});
	});

	test("an absent server state hides the action", () => {
		expect(watchedToggleModel(undefined, false)).toBeNull();
	});
});

describe("titleActionGates", () => {
	test("server-allowed play and download pass when the downloads capability is on", () => {
		expect(titleActionGates({ play: { allowed: true }, download: { allowed: true } }, true)).toEqual({
			play: { allowed: true, code: undefined },
			download: { allowed: true, code: undefined },
		});
	});

	test("a playback-blocked profile denies play and download with the server's code", () => {
		const gates = titleActionGates(
			{ play: { allowed: false, code: "profile.playback_blocked" }, download: { allowed: false, code: "profile.playback_blocked" } },
			true,
		);
		expect(gates.play).toEqual({ allowed: false, code: "profile.playback_blocked" });
		expect(gates.download).toEqual({ allowed: false, code: "profile.playback_blocked" });
	});

	test("a downloads-blocked profile denies only download, with the server's code", () => {
		const gates = titleActionGates({ play: { allowed: true }, download: { allowed: false, code: "profile.downloads_blocked" } }, true);
		expect(gates.play.allowed).toBe(true);
		expect(gates.download).toEqual({ allowed: false, code: "profile.downloads_blocked" });
	});

	test("a missing downloads capability denies an otherwise allowed download", () => {
		const gates = titleActionGates({ play: { allowed: true }, download: { allowed: true } }, false);
		expect(gates.download).toEqual({ allowed: false, code: "download.disabled" });
	});

	test("missing server decisions deny both actions without a code", () => {
		expect(titleActionGates(undefined, true)).toEqual({
			play: { allowed: false, code: undefined },
			download: { allowed: false, code: undefined },
		});
	});
});
