import { Dimensions } from "react-native";

import { darkColors } from "@/common/lib/theme";

import { buildTvTokens, tvSizeFor } from "./tv-scale";

// TV is always dark: no ThemeProvider is mounted on this surface, so these tokens are the single color source for TV.
export const tvColors = {
	...darkColors,
	focusFill: "#EEEEEE",
	focusText: "#060606",
	textSecondary: "#9E9E9E",
	navScrim: "rgba(6,6,6,0.92)",
} as const;

const { width, height } = Dimensions.get("window");
const tvTokens = buildTvTokens(width, height);

export const tvMetrics = tvTokens.metrics;

/** Scroll containers clip the focus scale: widen them by this much and pad the content back. */
export const tvBleed = tvTokens.bleed;

export const tvFont = tvTokens.font;

/** Per-screen layout widths/heights scale with the window like the shared metrics. */
export function tvSize(value: number): number {
	return tvSizeFor(value, width, height);
}
