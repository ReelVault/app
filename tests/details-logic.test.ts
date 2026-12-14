import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-constants", () => ({
	default: { expoConfig: null },
	expoConfig: null,
}));

const { episodeWindow, isPlayBlockedByLoadFailure } = await import("@/common/features/details/details-logic");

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

describe("isPlayBlockedByLoadFailure", () => {
	test("a failed playback query explains a disabled Play", () => {
		expect(isPlayBlockedByLoadFailure(true, true, false)).toBe(true);
		expect(isPlayBlockedByLoadFailure(true, false, true)).toBe(true);
	});

	test("healthy queries or an enabled Play need no explanation", () => {
		expect(isPlayBlockedByLoadFailure(true, false, false)).toBe(false);
		expect(isPlayBlockedByLoadFailure(false, true, true)).toBe(false);
	});
});
