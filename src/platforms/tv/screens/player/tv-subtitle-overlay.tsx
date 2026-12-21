import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import type { PlaybackClock } from "@/common/features/player/playback-clock";
import { resolveSubtitleAppearance, type SubtitleAppearancePreferences } from "@/common/features/player/subtitle-appearance";
import { useVisibleCueText } from "@/common/features/player/use-visible-cue-text";
import { fontFamily } from "@/common/lib/fonts";
import type { SubtitleCue } from "@/common/lib/srt";
import { tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvText } from "@/platforms/tv/ui/tv-text";

// `normal` keeps the size this overlay always rendered at (22px) before preferences were applied.
const SUBTITLE_FONT_SIZES = { small: 18, normal: 22, large: 28, "extra-large": 36 } as const;
const RAISED_BOTTOM = tvSize(210);
const LOWERED_BOTTOM = tvSize(56);
const RAISED_TOP = tvSize(120);
const LOWERED_TOP = tvSize(56);

export interface TvSubtitleOverlayProps {
	clock: PlaybackClock;
	streamStartTime: number;
	cues: readonly SubtitleCue[];
	subtitlesVisible: boolean;
	subtitleDelayMs: number;
	raised: boolean;
	preferences: SubtitleAppearancePreferences | undefined;
}

const styles = StyleSheet.create({
	anchor: {
		position: "absolute",
		left: tvMetrics.safeX,
		right: tvMetrics.safeX,
		alignItems: "center",
	},
	anchorMiddle: {
		top: 0,
		bottom: 0,
		justifyContent: "center",
	},
	bar: {
		alignSelf: "center",
		maxWidth: "90%",
		paddingHorizontal: 16,
		paddingVertical: 8,
		borderRadius: tvMetrics.radius,
	},
	text: {
		fontFamily: fontFamily.label,
		textAlign: "center",
		textShadowColor: "rgba(0,0,0,0.95)",
		textShadowOffset: { width: 0, height: 2 },
		textShadowRadius: 6,
	},
});

export function TvSubtitleOverlay({
	clock,
	streamStartTime,
	cues,
	subtitlesVisible,
	subtitleDelayMs,
	raised,
	preferences,
}: TvSubtitleOverlayProps): ReactNode {
	const text = useVisibleCueText(clock, streamStartTime, cues, subtitlesVisible, subtitleDelayMs);
	if (text === undefined) return null;
	const appearance = resolveSubtitleAppearance(preferences, SUBTITLE_FONT_SIZES);
	let anchorStyle: Array<(typeof styles)["anchor"] | (typeof styles)["anchorMiddle"] | { top: number } | { bottom: number }>;
	if (appearance.position === "middle") {
		anchorStyle = [styles.anchor, styles.anchorMiddle];
	} else if (appearance.position === "top") {
		anchorStyle = [styles.anchor, { top: raised ? RAISED_TOP : LOWERED_TOP }];
	} else {
		anchorStyle = [styles.anchor, { bottom: raised ? RAISED_BOTTOM : LOWERED_BOTTOM }];
	}
	return (
		<View pointerEvents="none" style={anchorStyle}>
			<View style={[styles.bar, { backgroundColor: appearance.backgroundColor }]}>
				<TvText color={appearance.color} style={[styles.text, { fontSize: appearance.fontSize, lineHeight: appearance.lineHeight }]}>
					{text}
				</TvText>
			</View>
		</View>
	);
}
