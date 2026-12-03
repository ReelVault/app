import { darkColors } from "@/lib/theme";

export const tvColors = {
	...darkColors,
	background: "#0B0D10",
	surface: "#14181D",
	surfaceElevated: "#1D232B",
	focusFill: "#F2F5F7",
	focusText: "#0B0D10",
	textSecondary: "#B4BCC6",
	navScrim: "rgba(11,13,16,0.92)",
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

export const tvFont = {
	hero: 40,
	title: 28,
	heading: 20,
	body: 15,
	label: 14,
	caption: 12,
} as const;
