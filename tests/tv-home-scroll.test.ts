import { describe, expect, test } from "bun:test";

import { shelfScrollOffset } from "@/platforms/tv/screens/home/tv-home-scroll";

describe("shelfScrollOffset", () => {
	test("the first shelf sits right below the hero section", () => {
		expect(shelfScrollOffset(0, [100, 200], 999, 500, 20)).toBe(500);
	});

	test("measured shelves add their layout height plus the row gap", () => {
		expect(shelfScrollOffset(2, [100, 200], 999, 500, 20)).toBe(840);
	});

	test("an unmeasured shelf falls back to the average item length, gap included", () => {
		expect(shelfScrollOffset(2, [], 300, 500, 20)).toBe(1100);
	});

	test("measured and unmeasured shelves mix per position", () => {
		expect(shelfScrollOffset(3, [100, undefined, 50], 300, 0, 10)).toBe(470);
	});

	test("a missing average contributes nothing instead of a bogus offset", () => {
		expect(shelfScrollOffset(2, [], 0, 100, 10)).toBe(100);
		expect(shelfScrollOffset(2, [], Number.NaN, 100, 10)).toBe(100);
	});
});
