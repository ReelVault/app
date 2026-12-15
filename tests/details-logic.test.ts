import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-constants", () => ({
	default: { expoConfig: null },
	expoConfig: null,
}));

const { episodeWindow, playbackLoadFailure, titleActionGates } = await import("@/common/features/details/details-logic");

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
