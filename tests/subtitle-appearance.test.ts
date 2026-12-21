import { describe, expect, test } from "bun:test";

import { resolveSubtitleAppearance } from "@/common/features/player/subtitle-appearance";

const PHONE_FONT_SIZES = { small: 14, normal: 16, large: 18, "extra-large": 22 } as const;
const TV_FONT_SIZES = { small: 18, normal: 22, large: 28, "extra-large": 36 } as const;

describe("resolveSubtitleAppearance", () => {
	test("absent preferences resolve to the shipped defaults (normal/white/semi/bottom)", () => {
		expect(resolveSubtitleAppearance(undefined, PHONE_FONT_SIZES)).toEqual({
			fontSize: 16,
			lineHeight: 24,
			color: "#FFFFFF",
			backgroundColor: "rgba(0, 0, 0, 0.6)",
			position: "bottom",
		});
	});

	test("maps every subtitle size through the surface font-size table", () => {
		expect(resolveSubtitleAppearance({ subtitleSize: "small" }, PHONE_FONT_SIZES).fontSize).toBe(14);
		expect(resolveSubtitleAppearance({ subtitleSize: "large" }, PHONE_FONT_SIZES).fontSize).toBe(18);
		expect(resolveSubtitleAppearance({ subtitleSize: "extra-large" }, PHONE_FONT_SIZES).fontSize).toBe(22);
		// The TV table keeps the previous TV default size (22) at the default `normal` preference.
		expect(resolveSubtitleAppearance(undefined, TV_FONT_SIZES).fontSize).toBe(22);
		expect(resolveSubtitleAppearance({ subtitleSize: "small" }, TV_FONT_SIZES).fontSize).toBe(18);
		expect(resolveSubtitleAppearance({ subtitleSize: "extra-large" }, TV_FONT_SIZES).fontSize).toBe(36);
	});

	test("maps every subtitle color and background to the shared overlay colors", () => {
		expect(resolveSubtitleAppearance({ subtitleColor: "yellow" }, PHONE_FONT_SIZES).color).toBe("#FFE066");
		expect(resolveSubtitleAppearance({ subtitleColor: "cyan" }, PHONE_FONT_SIZES).color).toBe("#67E8F9");
		expect(resolveSubtitleAppearance({ subtitleColor: "green" }, PHONE_FONT_SIZES).color).toBe("#86EFAC");
		expect(resolveSubtitleAppearance({ subtitleBackground: "none" }, PHONE_FONT_SIZES).backgroundColor).toBe("transparent");
		expect(resolveSubtitleAppearance({ subtitleBackground: "solid" }, PHONE_FONT_SIZES).backgroundColor).toBe("#000000");
	});

	test("maps every subtitle position and keeps unspecified fields at their defaults", () => {
		expect(resolveSubtitleAppearance({ subtitlePosition: "top" }, PHONE_FONT_SIZES).position).toBe("top");
		expect(resolveSubtitleAppearance({ subtitlePosition: "middle" }, PHONE_FONT_SIZES).position).toBe("middle");

		const partial = resolveSubtitleAppearance({ subtitleColor: "cyan" }, PHONE_FONT_SIZES);
		expect(partial).toEqual({
			fontSize: 16,
			lineHeight: 24,
			color: "#67E8F9",
			backgroundColor: "rgba(0, 0, 0, 0.6)",
			position: "bottom",
		});
	});
});
