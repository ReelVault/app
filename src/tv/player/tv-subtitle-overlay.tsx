import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { type PlaybackClock, usePlaybackPosition } from "@/features/player/playback-clock";
import { findVisibleCue } from "@/features/player/player-logic";
import { fontFamily } from "@/lib/fonts";
import type { SubtitleCue } from "@/lib/srt";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const SUBTITLE_FONT_SIZE = 22;
const SUBTITLE_LINE_HEIGHT = 30;
const RAISED_BOTTOM = 210;
const LOWERED_BOTTOM = 56;

export interface TvSubtitleOverlayProps {
	clock: PlaybackClock;
	streamStartTime: number;
	cues: readonly SubtitleCue[];
	subtitlesVisible: boolean;
	subtitleDelayMs: number;
	raised: boolean;
}

const styles = StyleSheet.create({
	anchor: {
		position: "absolute",
		left: tvMetrics.safeX,
		right: tvMetrics.safeX,
		alignItems: "center",
	},
	text: {
		fontSize: SUBTITLE_FONT_SIZE,
		lineHeight: SUBTITLE_LINE_HEIGHT,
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
}: TvSubtitleOverlayProps): ReactNode {
	const absolutePosition = streamStartTime + usePlaybackPosition(clock);
	const text = findVisibleCue(cues, subtitlesVisible, absolutePosition * 1000 - subtitleDelayMs)?.text;
	if (text === undefined) return null;
	return (
		<View pointerEvents="none" style={[styles.anchor, { bottom: raised ? RAISED_BOTTOM : LOWERED_BOTTOM }]}>
			<TvText color={tvColors.textPrimary} style={styles.text}>
				{text}
			</TvText>
		</View>
	);
}
