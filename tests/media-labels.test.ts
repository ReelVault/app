import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

const { libraryTypeLabel, newContentLabel } = await import("@/common/lib/media-labels");

describe("libraryTypeLabel", () => {
	test("names each library type", () => {
		expect(libraryTypeLabel("movies")).toBe("Movies");
		expect(libraryTypeLabel("tv_shows")).toBe("TV shows");
		expect(libraryTypeLabel("local_videos")).toBe("Local videos");
	});
});

describe("newContentLabel", () => {
	test("draws the new-content call-out for the two server kinds", () => {
		expect(newContentLabel("title")).toBe("Recently added");
		expect(newContentLabel("episodes")).toBe("New season");
	});

	test("draws nothing when the server reports no new content", () => {
		expect(newContentLabel(null)).toBeUndefined();
		expect(newContentLabel(undefined)).toBeUndefined();
	});
});
