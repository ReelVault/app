import { describe, expect, test } from "bun:test";

import { computeLogoLayout, LOGO_GLYPHS } from "../src/common/features/splash/splash-layout";

describe("computeLogoLayout", () => {
	const layout = computeLogoLayout(300);

	test("glyphs tile the full width without gaps", () => {
		const first = layout.glyphs[0];
		const last = layout.glyphs[layout.glyphs.length - 1];
		expect(first?.left).toBe(0);
		expect((last?.left ?? 0) + (last?.width ?? 0)).toBeCloseTo(300);
		for (let index = 1; index < layout.glyphs.length; index += 1) {
			const previous = layout.glyphs[index - 1];
			const current = layout.glyphs[index];
			expect(current?.left).toBeCloseTo((previous?.left ?? 0) + (previous?.width ?? 0));
		}
	});

	test("ranks count outward from the icon on both sides", () => {
		const byKey = Object.fromEntries(layout.glyphs.map((glyph) => [glyph.key, glyph]));
		expect(byKey.icon?.side).toBe("icon");
		expect(byKey.icon?.rank).toBe(0);
		expect(byKey.V?.rank).toBe(1);
		expect(byKey.R?.rank).toBe(5);
		expect(byKey.u?.rank).toBe(1);
		expect(byKey.t?.rank).toBe(3);
		expect(byKey.R?.side).toBe("left");
		expect(byKey.t?.side).toBe("right");
		expect(layout.maxRank).toBe(5);
	});

	test("icon offset places the icon right of the wordmark center", () => {
		const icon = layout.glyphs.find((glyph) => glyph.side === "icon");
		expect(icon?.offsetFromIcon).toBe(0);
		expect(layout.iconOffset).toBeCloseTo((icon?.center ?? 0) - 150);
		expect(layout.iconOffset).toBeGreaterThan(0);
	});

	test("scales height with the viewBox aspect", () => {
		const units = (LOGO_GLYPHS.at(-1)?.end ?? 0) - (LOGO_GLYPHS[0]?.start ?? 0);
		expect(layout.height).toBeCloseTo((340 * 300) / units);
	});

	test("reveal extent reaches the outermost glyph edge", () => {
		const icon = layout.glyphs.find((glyph) => glyph.side === "icon");
		expect(layout.iconHalfWidth).toBeCloseTo((icon?.width ?? 0) / 2);
		expect(layout.iconCenter).toBeCloseTo(icon?.center ?? 0);
		expect(layout.revealExtent).toBeCloseTo(layout.iconCenter);
	});
});
