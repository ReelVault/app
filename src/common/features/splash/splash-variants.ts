import type { GlyphLayout, LogoLayout } from "@/common/features/splash/splash-layout";

export const INTRO_DURATION_MS = 1250;

const ICON_INTRO_SCALE = 1.5;
const ICON_BREATH = 0.06;
const ICON_LANDING_OVERSHOOT = 1.4;
const GLYPH_DRIFT = 10;
const GLYPH_START_OPACITY = 0.35;
const GLOW_PEAK_OPACITY = 0.55;

export interface GlyphFrame {
	opacity: number;
	x: number;
	scale: number;
	clipStart: number;
	clipEnd: number;
}

function clamp01(value: number): number {
	"worklet";
	return Math.min(1, Math.max(0, value));
}

function window01(t: number, start: number, length: number): number {
	"worklet";
	return clamp01((t - start) / length);
}

function easeOutCubic(p: number): number {
	"worklet";
	return 1 - (1 - p) ** 3;
}

function easeInOutCubic(p: number): number {
	"worklet";
	return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
}

function easeOutBack(p: number, overshoot: number): number {
	"worklet";
	return 1 + (overshoot + 1) * (p - 1) ** 3 + overshoot * (p - 1) ** 2;
}

function revealProgress(t: number): number {
	"worklet";
	return easeOutCubic(window01(t, 0.24, 0.62));
}

export function iconShift(t: number, layout: LogoLayout): number {
	"worklet";
	return -layout.iconOffset * (1 - easeInOutCubic(window01(t, 0.12, 0.6)));
}

export function revealedDistance(t: number, layout: LogoLayout): number {
	"worklet";
	return layout.iconHalfWidth + revealProgress(t) * (layout.revealExtent - layout.iconHalfWidth);
}

export function edgeFeatherOpacity(t: number): number {
	"worklet";
	const progress = revealProgress(t);
	return progress > 0 && progress < 1 ? 1 - progress ** 4 : 0;
}

export function glowOpacity(t: number): number {
	"worklet";
	return GLOW_PEAK_OPACITY * easeOutCubic(window01(t, 0, 0.18)) * (1 - window01(t, 0.25, 0.5));
}

export function revealFrame(t: number, glyph: GlyphLayout, layout: LogoLayout): GlyphFrame {
	"worklet";
	const x = iconShift(t, layout);
	if (glyph.side === "icon") {
		const breath = 1 + ICON_BREATH * Math.sin(Math.PI * window01(t, 0, 0.16));
		const landing = easeOutBack(window01(t, 0.12, 0.62), ICON_LANDING_OVERSHOOT);
		return {
			opacity: 1,
			x,
			scale: (ICON_INTRO_SCALE + (1 - ICON_INTRO_SCALE) * landing) * breath,
			clipStart: 0,
			clipEnd: 0,
		};
	}
	const revealed = revealedDistance(t, layout);
	const nearEdge = Math.abs(glyph.offsetFromIcon) - glyph.width / 2;
	const hidden = clamp01((nearEdge + glyph.width - revealed) / glyph.width);
	const shown = easeOutCubic(clamp01((revealed - nearEdge) / glyph.width));
	const towardIcon = glyph.side === "left" ? 1 : -1;
	return {
		opacity: hidden >= 1 ? 0 : GLYPH_START_OPACITY + (1 - GLYPH_START_OPACITY) * shown,
		x: x + GLYPH_DRIFT * towardIcon * (1 - shown),
		scale: 1,
		clipStart: glyph.side === "left" ? hidden : 0,
		clipEnd: glyph.side === "right" ? hidden : 0,
	};
}
