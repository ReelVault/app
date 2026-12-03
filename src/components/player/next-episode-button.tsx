import FastForward from "lucide-react-native/icons/fast-forward";
import type { ReactNode } from "react";
import { View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { type PlaybackClock, usePlaybackPosition } from "@/features/player/playback-clock";
import { isNearEnd, shouldShowNextEpisode } from "@/features/player/player-logic";
import { t } from "@/i18n/messages";
import { iconSize } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { playerStyles } from "./player-styles";

export function NextEpisodeButton({
	clock,
	streamStartTime,
	shownDuration,
	nextEpisode,
	ended,
	controlsVisible,
	onPress,
}: {
	clock: PlaybackClock;
	streamStartTime: number;
	shownDuration: number;
	nextEpisode: { mediaFileId: string } | null;
	ended: boolean;
	controlsVisible: boolean;
	onPress: () => void;
}): ReactNode {
	const { colors } = useTheme();
	const absolutePosition = streamStartTime + usePlaybackPosition(clock);
	const nearEnd = isNearEnd(shownDuration, nextEpisode, absolutePosition);
	if (!shouldShowNextEpisode(nearEnd, ended, controlsVisible)) return null;
	return (
		<View style={[playerStyles.skipButton, { bottom: 148 }]}>
			<AppButton
				label={t().playerNextEpisode()}
				variant="tonal"
				icon={<FastForward size={iconSize.sm} color={colors.textPrimary} />}
				onPress={onPress}
			/>
		</View>
	);
}
