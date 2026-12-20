import { describe, expect, mock, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

await mock.module("react-native", () => ({
	Dimensions: { get: () => ({ height: 540, width: 960 }) },
}));

const {
	buildTvTokens,
	TV_MAX_SCALE,
	TV_MIN_SCALE,
	TV_OVERSCAN_RATIO,
	TV_REFERENCE_SHORTEST_SIDE,
	tvFontFor,
	tvMetricsFor,
	tvScaleFor,
	tvSizeFor,
} = await import("@/platforms/tv/ui/tv-scale");
const { tvBleed, tvFont, tvMetrics, tvSize } = await import("@/platforms/tv/ui/tokens");

describe("TV token scaling", () => {
	test("uses the 960x540dp reference canvas at scale 1", () => {
		expect(tvScaleFor(960, 540)).toBe(1);
		expect(tvScaleFor(540, 960)).toBe(1);
		expect(TV_REFERENCE_SHORTEST_SIDE).toBe(540);
		expect(tvMetricsFor(960, 540)).toMatchObject({
			safeX: 48,
			railWidth: 64,
			contentX: 96,
			posterWidth: 120,
			posterHeight: 180,
			landscapeWidth: 220,
			landscapeHeight: 124,
			focusScale: 1.08,
		});
		expect(tvFontFor(960, 540)).toEqual({ hero: 40, title: 28, heading: 20, body: 15, label: 14, caption: 12 });
	});

	test("scales metrics and fonts from the shortest side for other TV resolutions", () => {
		const scale720 = 720 / 540;
		const metrics720 = tvMetricsFor(1280, 720);
		expect(tvScaleFor(1280, 720)).toBeCloseTo(scale720);
		expect(metrics720.posterWidth).toBe(160);
		expect(metrics720.posterHeight).toBe(240);
		expect(metrics720.railWidth).toBe(85);
		expect(tvFontFor(1280, 720).body).toBe(20);
		expect(tvFontFor(1280, 720).hero).toBe(53);

		const metrics480 = tvMetricsFor(720, 480);
		expect(tvScaleFor(720, 480)).toBeCloseTo(480 / 540);
		expect(metrics480.posterWidth).toBe(107);
		expect(tvFontFor(720, 480).body).toBe(13);
	});

	test("clamps extreme scales and falls back to 1 for invalid windows", () => {
		expect(tvScaleFor(100, 100)).toBe(TV_MIN_SCALE);
		expect(tvScaleFor(3840, 2160)).toBe(TV_MAX_SCALE);
		expect(tvScaleFor(Number.NaN, 540)).toBe(1);
		expect(tvScaleFor(0, 0)).toBe(1);
	});

	test("keeps at least a 5% overscan margin on every edge", () => {
		expect(TV_OVERSCAN_RATIO).toBe(0.05);
		const metrics = tvMetricsFor(720, 480);
		expect(metrics.safeX).toBeGreaterThanOrEqual(Math.ceil(720 * 0.05));
		expect(metrics.safeTop).toBeGreaterThanOrEqual(Math.ceil(480 * 0.05));
		expect(metrics.safeBottom).toBeGreaterThanOrEqual(Math.ceil(480 * 0.05));
		const reference = tvMetricsFor(960, 540);
		expect(reference.safeX).toBeGreaterThanOrEqual(Math.ceil(960 * 0.05));
		expect(reference.safeTop).toBeGreaterThanOrEqual(Math.ceil(540 * 0.05));
		expect(tvMetricsFor(540, 960)).toEqual(reference);
	});

	test("derives the focus bleed from the scaled gap", () => {
		const tokens = buildTvTokens(1280, 720);
		expect(tokens.bleed.outer.marginHorizontal).toBe(-tokens.metrics.gap);
		expect(tokens.bleed.inner.paddingHorizontal).toBe(tokens.metrics.gap);
		expect(tokens.bleed.inner.paddingVertical).toBe(Math.round(tokens.metrics.gap / 2));
	});

	test("tokens use the runtime window dimensions", () => {
		expect(tvMetrics.posterWidth).toBe(120);
		expect(tvMetrics.safeTop).toBe(27);
		expect(tvFont.body).toBe(15);
		expect(tvBleed.outer.marginHorizontal).toBe(-12);
		const source = readFileSync(join(import.meta.dir, "..", "src/platforms/tv/ui/tokens.ts"), "utf8");
		expect(source).toContain('Dimensions.get("window")');
		expect(source).toContain("buildTvTokens(width, height)");
		expect(source).toContain("tvSizeFor(value, width, height)");
	});

	test("scales per-screen dimensions by the same window factor", () => {
		expect(tvSizeFor(420, 960, 540)).toBe(420);
		expect(tvSizeFor(580, 1280, 720)).toBe(773);
		expect(tvSizeFor(760, 720, 480)).toBe(676);
		expect(tvSizeFor(44, 720, 480)).toBe(39);
		expect(tvSizeFor(420, 100, 100)).toBe(Math.round(420 * TV_MIN_SCALE));
		expect(tvSizeFor(10_000, 3840, 2160)).toBe(Math.round(10_000 * TV_MAX_SCALE));
		expect(tvSizeFor(0, 960, 540)).toBe(0);
		expect(tvSizeFor(-5, 960, 540)).toBe(0);
		expect(tvSizeFor(Number.NaN, 960, 540)).toBe(0);
		expect(tvSize(420)).toBe(420);
	});

	test("every TV layout constant and numeric JSX dimension uses the scaling helper", () => {
		const root = join(import.meta.dir, "..", "src/platforms/tv");
		const allowedUnscaled = new Set(["HERO_IMAGE_WIDTH", "CONTINUE_CARD_IMAGE_WIDTH", "THUMB_WIDTH"]);
		const unscaled: string[] = [];
		for (const path of readdirSync(root, { recursive: true }) as string[]) {
			if (!(path.endsWith(".ts") || path.endsWith(".tsx"))) continue;
			const source = readFileSync(join(root, path), "utf8");
			for (const match of source.matchAll(
				/^(?:export )?const ([A-Z][A-Z0-9_]*(?:WIDTH|HEIGHT|SIZE|BOTTOM|TOP|ROOM|INSET|GAP|END)) = (\d+);$/gm,
			)) {
				if (!allowedUnscaled.has(match[1] ?? "")) unscaled.push(`${path}: ${match[1]}`);
			}
			for (const match of source.matchAll(/\b(?:width|height|size)=\{\d+\}/g)) {
				unscaled.push(`${path}: ${match[0]}`);
			}
		}
		expect(unscaled).toEqual([]);
	});
});
