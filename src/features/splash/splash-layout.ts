type GlyphSide = "left" | "icon" | "right";

export type GlyphLayer = "primary" | "white" | "icon";

export interface GlyphSource {
	key: string;
	start: number;
	end: number;
	layers: readonly GlyphLayer[];
}

export interface GlyphLayout {
	key: string;
	layers: readonly GlyphLayer[];
	side: GlyphSide;
	rank: number;
	viewBoxStart: number;
	viewBoxWidth: number;
	left: number;
	width: number;
	center: number;
	offsetFromIcon: number;
}

export interface LogoLayout {
	width: number;
	height: number;
	viewBoxTop: number;
	viewBoxHeight: number;
	iconOffset: number;
	iconCenter: number;
	iconHalfWidth: number;
	revealExtent: number;
	maxRank: number;
	glyphs: GlyphLayout[];
}

export const LOGO_GLYPHS: readonly GlyphSource[] = [
	{ key: "R", start: 98, end: 310, layers: ["primary"] },
	{ key: "e1", start: 310, end: 492, layers: ["primary"] },
	{ key: "e2", start: 492, end: 682, layers: ["primary"] },
	{ key: "l1", start: 682, end: 770, layers: ["primary"] },
	{ key: "V", start: 770, end: 1123, layers: ["white"] },
	{ key: "icon", start: 1123, end: 1490, layers: ["icon"] },
	{ key: "u", start: 1490, end: 1690, layers: ["white"] },
	{ key: "l2", start: 1690, end: 1778, layers: ["white"] },
	{ key: "t", start: 1778, end: 1922, layers: ["white"] },
];

const VIEWBOX_TOP = 80;
const VIEWBOX_HEIGHT = 340;

function sideOf(index: number, iconIndex: number): GlyphSide {
	if (index < iconIndex) return "left";
	if (index > iconIndex) return "right";
	return "icon";
}

export function computeLogoLayout(width: number, glyphs: readonly GlyphSource[] = LOGO_GLYPHS): LogoLayout {
	const iconIndex = glyphs.findIndex((glyph) => glyph.layers.includes("icon"));
	if (iconIndex < 0) throw new Error("Logo needs an icon glyph");
	const first = glyphs[0];
	const last = glyphs[glyphs.length - 1];
	const units = last.end - first.start;
	const scale = width / units;
	const toDp = (value: number): number => (value - first.start) * scale;
	const icon = glyphs[iconIndex];
	const iconCenter = toDp((icon.start + icon.end) / 2);
	const laid = glyphs.map((glyph, index): GlyphLayout => {
		const left = toDp(glyph.start);
		const glyphWidth = (glyph.end - glyph.start) * scale;
		const center = left + glyphWidth / 2;
		return {
			key: glyph.key,
			layers: glyph.layers,
			side: sideOf(index, iconIndex),
			rank: Math.abs(index - iconIndex),
			viewBoxStart: glyph.start,
			viewBoxWidth: glyph.end - glyph.start,
			left,
			width: glyphWidth,
			center,
			offsetFromIcon: center - iconCenter,
		};
	});
	return {
		width,
		height: VIEWBOX_HEIGHT * scale,
		viewBoxTop: VIEWBOX_TOP,
		viewBoxHeight: VIEWBOX_HEIGHT,
		iconOffset: iconCenter - width / 2,
		iconCenter,
		iconHalfWidth: ((icon.end - icon.start) * scale) / 2,
		revealExtent: Math.max(...laid.map((glyph) => Math.abs(glyph.offsetFromIcon) + glyph.width / 2)),
		maxRank: Math.max(iconIndex, glyphs.length - 1 - iconIndex),
		glyphs: laid,
	};
}
