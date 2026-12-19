import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

await mock.module("react-native", () => ({
	Dimensions: { get: () => ({ height: 540, width: 960 }) },
}));

const { RAIL_INSET, RAIL_ITEM_WIDTH, RAIL_LABEL_END, RAIL_LABEL_GAP, railExpandedWidth } = await import(
	"@/platforms/tv/ui/tv-side-rail-layout"
);

describe("railExpandedWidth", () => {
	test("adds the measured label width to the fixed rail chrome", () => {
		const base = RAIL_INSET * 2 + RAIL_ITEM_WIDTH + RAIL_LABEL_GAP + RAIL_LABEL_END;
		expect(railExpandedWidth(0)).toBe(base);
		expect(railExpandedWidth(52.3)).toBe(base + 53);
	});

	test("ignores negative and non-finite measurements", () => {
		expect(railExpandedWidth(-10)).toBe(railExpandedWidth(0));
		expect(railExpandedWidth(Number.NaN)).toBe(railExpandedWidth(0));
		expect(railExpandedWidth(Number.POSITIVE_INFINITY)).toBe(railExpandedWidth(0));
	});
});

describe("TV rail label measurement", () => {
	test("measures rendered labels with onTextLayout instead of estimating from characters", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/platforms/tv/ui/tv-side-rail.tsx"), "utf8");
		expect(source).toContain("onTextLayout");
		expect(source).toContain("event.nativeEvent.lines[0]?.width");
		expect(source).not.toContain("LABEL_CHAR_WIDTH");
		expect(source).not.toContain(".map((label) => label.length)");
		expect(source).toContain("railExpandedWidth(longestLabelWidth)");
	});
});
