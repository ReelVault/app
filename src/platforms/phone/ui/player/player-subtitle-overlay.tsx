import type { ReactNode } from "react";
import { Text, View } from "react-native";

import type { PlaybackClock } from "@/common/features/player/playback-clock";
import { resolveSubtitleAppearance, type SubtitleAppearancePreferences } from "@/common/features/player/subtitle-appearance";
import { useVisibleCueText } from "@/common/features/player/use-visible-cue-text";
import type { findCueAt } from "@/common/lib/srt";
import { typography } from "@/platforms/phone/ui/tokens";

import { playerStyles } from "./player-styles";

const SUBTITLE_FONT_SIZES = { small: typography.label, normal: typography.body, large: 18, "extra-large": 22 } as const;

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
	preferences: SubtitleAppearancePreferences | undefined;
}): ReactNode {
	const text = useVisibleCueText(clock, streamStartTime, cues, subtitlesVisible, subtitleDelayMs);
	if (text === undefined) return null;
	const appearance = resolveSubtitleAppearance(preferences, SUBTITLE_FONT_SIZES);
	return (
		<View style={SUBTITLE_ANCHOR_STYLES[appearance.position]} pointerEvents="none">
			<View
				style={[
					playerStyles.subtitleBar,
					{ backgroundColor: appearance.backgroundColor },
					appearance.position !== "bottom" ? { marginBottom: 0 } : null,
				]}
			>
				<Text style={[playerStyles.subtitleText, { color: appearance.color, fontSize: appearance.fontSize }]}>{text}</Text>
			</View>
		</View>
	);
}
