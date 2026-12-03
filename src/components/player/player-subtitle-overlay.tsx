import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { type PlaybackClock, usePlaybackPosition } from "@/features/player/playback-clock";
import { findVisibleCue } from "@/features/player/player-logic";
import type { findCueAt } from "@/lib/srt";
import { overlay, typography } from "@/lib/theme";
import { playerStyles } from "./player-styles";

const SUBTITLE_FONT_SIZES = { small: typography.label, normal: typography.body, large: 18, "extra-large": 22 };

const SUBTITLE_COLORS = { white: overlay.white, yellow: "#FFE066", cyan: "#67E8F9", green: "#86EFAC" };

const SUBTITLE_BACKGROUNDS = { none: "transparent", semi: overlay.medium, solid: overlay.black };

const SUBTITLE_ANCHOR_STYLES = {
	bottom: [playerStyles.subtitleAnchor, playerStyles.subtitleAnchorBottom],
	middle: [playerStyles.subtitleAnchor, playerStyles.subtitleAnchorMiddle],
	top: [playerStyles.subtitleAnchor, playerStyles.subtitleAnchorTop],
};

export function PlayerSubtitleOverlay({
	clock,
	streamStartTime,
	cues,
	subtitlesVisible,
	subtitleDelayMs,
	preferences,
}: {
	clock: PlaybackClock;
	streamStartTime: number;
	cues: Parameters<typeof findCueAt>[0];
	subtitlesVisible: boolean;
	subtitleDelayMs: number;
	preferences:
		| {
				subtitlePosition?: keyof typeof SUBTITLE_ANCHOR_STYLES;
				subtitleBackground?: keyof typeof SUBTITLE_BACKGROUNDS;
				subtitleColor?: keyof typeof SUBTITLE_COLORS;
				subtitleSize?: keyof typeof SUBTITLE_FONT_SIZES;
		  }
		| undefined;
}): ReactNode {
	const absolutePosition = streamStartTime + usePlaybackPosition(clock);
	const text = findVisibleCue(cues, subtitlesVisible, absolutePosition * 1000 - subtitleDelayMs)?.text;
	if (text === undefined) return null;
	const position = preferences?.subtitlePosition ?? "bottom";
	const background = preferences?.subtitleBackground ?? "semi";
	const color = preferences?.subtitleColor ?? "white";
	const fontSize = preferences?.subtitleSize ?? "normal";
	return (
		<View style={SUBTITLE_ANCHOR_STYLES[position]} pointerEvents="none">
			<View
				style={[
					playerStyles.subtitleBar,
					{ backgroundColor: SUBTITLE_BACKGROUNDS[background] },
					position !== "bottom" ? { marginBottom: 0 } : null,
				]}
			>
				<Text style={[playerStyles.subtitleText, { color: SUBTITLE_COLORS[color], fontSize: SUBTITLE_FONT_SIZES[fontSize] }]}>{text}</Text>
			</View>
		</View>
	);
}
