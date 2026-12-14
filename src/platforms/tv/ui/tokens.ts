import { darkColors } from "@/common/lib/theme";

// TV is always dark: no ThemeProvider is mounted on this surface, so these tokens are the single color source for TV.
export const tvColors = {
	...darkColors,
	focusFill: "#EEEEEE",
	focusText: "#060606",
	textSecondary: "#9E9E9E",
	navScrim: "rgba(6,6,6,0.92)",
} as const;

export const tvMetrics = {
	safeX: 48,
	railWidth: 64,
	contentX: 96,
	safeTop: 24,
	safeBottom: 24,
	navHeight: 44,
	gap: 12,
	rowGap: 18,
	radius: 8,
	radiusLg: 14,
	posterWidth: 120,
	posterHeight: 180,
	landscapeWidth: 220,
	landscapeHeight: 124,
	focusScale: 1.08,
	focusBorder: 3,
} as const;

/** Scroll containers clip the focus scale: widen them by this much and pad the content back. */
export const tvBleed = { outer: { marginHorizontal: -12 }, inner: { paddingHorizontal: 12, paddingVertical: 6 } } as const;

export const tvFont = {
	hero: 40,
	title: 28,
	heading: 20,
	body: 15,
	label: 14,
	caption: 12,
} as const;
