import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-secure-store", () => ({
	WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
	getItemAsync: () => Promise.resolve(null),
	setItemAsync: () => Promise.resolve(),
	deleteItemAsync: () => Promise.resolve(),
}));

const { activeSubtitleIdFor, subtitlesVisibleFor } = await import("@/common/features/player/use-subtitle-track");

describe("activeSubtitleIdFor", () => {
	test("the in-session choice wins over the session track", () => {
		expect(activeSubtitleIdFor("sub-b", "sub-a")).toBe("sub-b");
	});

	test("an explicit no-subtitles choice wins over the session track", () => {
		expect(activeSubtitleIdFor(null, "sub-a")).toBeNull();
	});

	test("without a choice the session track is active", () => {
		expect(activeSubtitleIdFor(undefined, "sub-a")).toBe("sub-a");
	});

	test("without a choice or a session track nothing is active", () => {
		expect(activeSubtitleIdFor(undefined, undefined)).toBeNull();
		expect(activeSubtitleIdFor(undefined, null)).toBeNull();
	});
});

describe("subtitlesVisibleFor", () => {
	test("a chosen track is visible even when the session had subtitles off", () => {
		expect(subtitlesVisibleFor("sub-a", false)).toBe(true);
		expect(subtitlesVisibleFor("sub-a", undefined)).toBe(true);
	});

	test("an explicit no-subtitles choice hides subtitles even when the session had them on", () => {
		expect(subtitlesVisibleFor(null, true)).toBe(false);
	});

	test("without a choice the session setting decides", () => {
		expect(subtitlesVisibleFor(undefined, true)).toBe(true);
		expect(subtitlesVisibleFor(undefined, false)).toBe(false);
		expect(subtitlesVisibleFor(undefined, undefined)).toBe(false);
	});
});
