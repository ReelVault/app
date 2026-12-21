import FastForward from "lucide-react-native/icons/fast-forward";
import type { ReactNode } from "react";
import { View } from "react-native";

import { type PlaybackClock, usePlaybackDerived } from "@/common/features/player/playback-clock";
import { isNearEnd, shouldShowNextEpisode } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { iconSize, layout } from "@/platforms/phone/ui/tokens";

import { playerStyles } from "./player-styles";

export function NextEpisodeButton({
	clock,
	streamStartTime,
	shownDuration,
	nextEpisode,
	ended,
	controlsVisible,
	onPress,
	insets,
}: {
	clock: PlaybackClock;
	streamStartTime: number;
	shownDuration: number;
	nextEpisode: { mediaFileId: string } | null;
	ended: boolean;
	controlsVisible: boolean;
	onPress: () => void;
	insets: { right: number };
}): ReactNode {
	const { colors } = useTheme();
	const nearEnd = usePlaybackDerived(clock, () => isNearEnd(shownDuration, nextEpisode, streamStartTime + clock.getPosition()));
	if (!shouldShowNextEpisode(nearEnd, ended, controlsVisible)) return null;
	return (
		<View style={[playerStyles.skipButton, { bottom: 148, right: Math.max(layout.screenX, insets.right) }]}>
			<AppButton
				label={t().playerNextEpisode()}
				variant="tonal"
				icon={<FastForward size={iconSize.sm} color={colors.textPrimary} />}
				onPress={onPress}
			/>
		</View>
	);
}
