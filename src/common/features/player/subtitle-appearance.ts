import type { ProfilePreferences } from "@reelvault/sdk/common";

import { overlay } from "@/common/lib/theme";

export type SubtitleSize = ProfilePreferences["subtitleSize"];
type SubtitlePosition = ProfilePreferences["subtitlePosition"];
type SubtitleColor = ProfilePreferences["subtitleColor"];
type SubtitleBackground = ProfilePreferences["subtitleBackground"];

/** The four appearance fields of the profile preferences; every field may still be absent while preferences load. */
export type SubtitleAppearancePreferences = Partial<
	Pick<ProfilePreferences, "subtitleSize" | "subtitlePosition" | "subtitleColor" | "subtitleBackground">
>;

export interface ResolvedSubtitleAppearance {
	fontSize: number;
	lineHeight: number;
	color: string;
	backgroundColor: string;
	position: SubtitlePosition;
}

const SUBTITLE_COLORS: Record<SubtitleColor, string> = { white: overlay.white, yellow: "#FFE066", cyan: "#67E8F9", green: "#86EFAC" };

const SUBTITLE_BACKGROUNDS: Record<SubtitleBackground, string> = { none: "transparent", semi: overlay.medium, solid: overlay.black };

/**
 * The one mapping from subtitle appearance preferences to concrete style values, shared by the phone and TV
 * overlays. Font size is the only surface input: each surface passes its own size table (TV views from farther
 * away), while color, background and position — and the defaults when preferences are absent, `normal` size /
 * `white` / `semi` background / `bottom` position — are identical everywhere.
 */
export function resolveSubtitleAppearance(
	preferences: SubtitleAppearancePreferences | undefined,
	fontSizes: Record<SubtitleSize, number>,
): ResolvedSubtitleAppearance {
	const fontSize = fontSizes[preferences?.subtitleSize ?? "normal"];
	return {
		fontSize,
		lineHeight: fontSize + 8,
		color: SUBTITLE_COLORS[preferences?.subtitleColor ?? "white"],
		backgroundColor: SUBTITLE_BACKGROUNDS[preferences?.subtitleBackground ?? "semi"],
		position: preferences?.subtitlePosition ?? "bottom",
	};
}
