import { describe, expect, test } from "bun:test";

import { panelScrollOffset } from "@/platforms/tv/screens/player/tv-player-panel-scroll";

describe("panelScrollOffset", () => {
	test("the first option sits right below the top padding", () => {
		expect(panelScrollOffset(0, 56, 12, 6)).toBe(6);
	});

	test("every preceding row adds its height plus the container gap", () => {
		expect(panelScrollOffset(15, 56, 12, 6)).toBe(1026);
	});

	test("a missing average contributes only the gap instead of a bogus offset", () => {
		expect(panelScrollOffset(3, 0, 12, 6)).toBe(42);
		expect(panelScrollOffset(3, Number.NaN, 12, 6)).toBe(42);
	});
});
