// The TV kit is designed for a 960x540dp window (1080p at density 320). Sizes scale from the
// window's shortest side so 720p and 4K panels keep the same 10-foot proportions, and the safe
// margins never drop below a 5% overscan zone.
export const TV_REFERENCE_SHORTEST_SIDE = 540;
export const TV_OVERSCAN_RATIO = 0.05;
export const TV_MIN_SCALE = 0.75;
export const TV_MAX_SCALE = 1.5;

const BASE_METRICS = {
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

const BASE_FONT = {
	hero: 40,
	title: 28,
	heading: 20,
	body: 15,
	label: 14,
	caption: 12,
} as const;

export type TvMetrics = { [K in keyof typeof BASE_METRICS]: number };
export type TvFont = { [K in keyof typeof BASE_FONT]: number };

export interface TvTokens {
	readonly metrics: TvMetrics;
	readonly font: TvFont;
	readonly bleed: {
		readonly outer: { readonly marginHorizontal: number };
		readonly inner: { readonly paddingHorizontal: number; readonly paddingVertical: number };
	};
}

export function tvScaleFor(width: number, height: number): number {
	const shortest = Math.min(width, height);
	if (!Number.isFinite(shortest) || shortest <= 0) return 1;
	return Math.min(TV_MAX_SCALE, Math.max(TV_MIN_SCALE, shortest / TV_REFERENCE_SHORTEST_SIDE));
}

/** Scale a per-screen dp dimension by the same window factor as the shared TV tokens. */
export function tvSizeFor(value: number, width: number, height: number): number {
	if (!Number.isFinite(value) || value <= 0) return 0;
	return Math.max(1, Math.round(value * tvScaleFor(width, height)));
}

function positiveDimension(value: number): number {
	return Number.isFinite(value) && value > 0 ? value : 0;
}

export function tvMetricsFor(width: number, height: number): TvMetrics {
	const scale = tvScaleFor(width, height);
	const scaled = (value: number): number => Math.round(value * scale);
	// TV is a landscape surface: derive horizontal overscan from the long side so an initial
	// reversed Dimensions reading still yields the same margins.
	const longSide = positiveDimension(Math.max(width, height));
	const shortSide = positiveDimension(Math.min(width, height));
	const overscanX = Math.ceil(longSide * TV_OVERSCAN_RATIO);
	const overscanY = Math.ceil(shortSide * TV_OVERSCAN_RATIO);
	const railWidth = scaled(BASE_METRICS.railWidth);
	const safeX = Math.max(scaled(BASE_METRICS.safeX), overscanX);
	return {
		safeX,
		railWidth,
		// Keep the content's 32dp gap after the collapsed rail while never sitting inside the overscan margin.
		contentX: Math.max(railWidth + scaled(BASE_METRICS.contentX - BASE_METRICS.railWidth), overscanX),
		safeTop: Math.max(scaled(BASE_METRICS.safeTop), overscanY),
		safeBottom: Math.max(scaled(BASE_METRICS.safeBottom), overscanY),
		navHeight: scaled(BASE_METRICS.navHeight),
		gap: scaled(BASE_METRICS.gap),
		rowGap: scaled(BASE_METRICS.rowGap),
		radius: scaled(BASE_METRICS.radius),
		radiusLg: scaled(BASE_METRICS.radiusLg),
		posterWidth: scaled(BASE_METRICS.posterWidth),
		posterHeight: scaled(BASE_METRICS.posterHeight),
		landscapeWidth: scaled(BASE_METRICS.landscapeWidth),
		landscapeHeight: scaled(BASE_METRICS.landscapeHeight),
		focusScale: BASE_METRICS.focusScale,
		focusBorder: Math.max(1, scaled(BASE_METRICS.focusBorder)),
	};
}

export function tvFontFor(width: number, height: number): TvFont {
	const scale = tvScaleFor(width, height);
	const scaled = (value: number): number => Math.max(1, Math.round(value * scale));
	return {
		hero: scaled(BASE_FONT.hero),
		title: scaled(BASE_FONT.title),
		heading: scaled(BASE_FONT.heading),
		body: scaled(BASE_FONT.body),
		label: scaled(BASE_FONT.label),
		caption: scaled(BASE_FONT.caption),
	};
}

export function buildTvTokens(width: number, height: number): TvTokens {
	const metrics = tvMetricsFor(width, height);
	return {
		metrics,
		font: tvFontFor(width, height),
		bleed: {
			outer: { marginHorizontal: -metrics.gap },
			inner: { paddingHorizontal: metrics.gap, paddingVertical: Math.max(2, Math.round(metrics.gap / 2)) },
		},
	};
}
