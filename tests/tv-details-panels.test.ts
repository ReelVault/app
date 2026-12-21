import { describe, expect, test } from "bun:test";

import { nextOpenPanel } from "@/platforms/tv/screens/details/tv-details-panels";

describe("nextOpenPanel", () => {
	test("opening a panel from no panel opens it", () => {
		expect(nextOpenPanel(null, "rating")).toBe("rating");
		expect(nextOpenPanel(null, "playlist")).toBe("playlist");
	});

	test("opening the other panel replaces the open one", () => {
		expect(nextOpenPanel("rating", "playlist")).toBe("playlist");
		expect(nextOpenPanel("playlist", "rating")).toBe("rating");
	});

	test("tapping the open panel closes it", () => {
		expect(nextOpenPanel("rating", "rating")).toBeNull();
		expect(nextOpenPanel("playlist", "playlist")).toBeNull();
	});
});
