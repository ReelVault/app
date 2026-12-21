import type { MediaChapter } from "@reelvault/sdk/common";
import AudioLines from "lucide-react-native/icons/audio-lines";
import Captions from "lucide-react-native/icons/captions";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { useSafeAreaInsets } from "react-native-safe-area-context";

import { type PlaybackClock, usePlaybackPosition } from "@/common/features/player/playback-clock";
import { playerHorizontalPadding } from "@/common/features/player/player-layout";
import { findActiveMarker, formatTime, SEEK_STEP_SECONDS, type SkipMarker } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { Scrubber } from "@/platforms/phone/ui/scrubber";
import { iconSize, layout } from "@/platforms/phone/ui/tokens";

import { CenterToggle } from "./center-toggle";
import { ChaptersControl } from "./chapters-control";
import { playerStyles } from "./player-styles";

export function PlayerControls({
	chapters,
	onSeek,
	onBack,
	onPickSubtitles,
	onPickAudio,
	subtitleCount,
	audioCount,
	paused,
	onTogglePause,
	ended,
	clock,
	streamStartTime,
	markers,
	onSkipMarker,
	shownDuration,
	onSeekCommit,
	onSeekCancel,
	onScrubStart,
	onScrubEnd,
	onChaptersSheetOpenChange,
	insets,
}: {
	chapters: MediaChapter[];
	onSeek: (seconds: number) => void;
	onBack: () => void;
	onPickSubtitles: () => void;
	onPickAudio: () => void;
	subtitleCount: number;
	audioCount: number;
	paused: boolean;
	onTogglePause: () => void;
	ended: boolean;
	clock: PlaybackClock;
	streamStartTime: number;
	markers: readonly SkipMarker[];
	onSkipMarker: (marker: SkipMarker) => void;
	shownDuration: number;
	onSeekCommit: (target: number) => void;
	onSeekCancel: () => void;
	onScrubStart?: () => void;
	onScrubEnd?: () => void;
	onChaptersSheetOpenChange?: (open: boolean) => void;
	insets: ReturnType<typeof useSafeAreaInsets>;
}): ReactNode {
	const { colors } = useTheme();
	const horizontal = playerHorizontalPadding(insets, layout.screenX);
	return (
		<View style={playerStyles.controls} pointerEvents="box-none">
			<View style={[playerStyles.topControls, { paddingTop: insets.top + 10, ...horizontal }]}>
				<AppPressable
					style={[playerStyles.backButton, { backgroundColor: overlay.medium }]}
					onPress={onBack}
					accessibilityRole="button"
					accessibilityLabel={t().goBack()}
				>
					<ChevronLeft size={iconSize.lg} color={colors.textPrimary} />
				</AppPressable>
				<View style={playerStyles.topSpacer} />
				<ChaptersControl
					chapters={chapters}
					clock={clock}
					streamStartTime={streamStartTime}
					onSeek={onSeek}
					onSheetOpenChange={onChaptersSheetOpenChange}
				/>
				{subtitleCount > 0 ? (
					<AppButton
						label={t().playerSubtitles()}
						variant="ghost"
						icon={<Captions size={iconSize.md} color={colors.textPrimary} />}
						style={playerStyles.iconButton}
						onPress={onPickSubtitles}
					/>
				) : null}
				{audioCount > 1 ? (
					<AppButton
						label={t().playerAudio()}
						variant="ghost"
						icon={<AudioLines size={iconSize.md} color={colors.textPrimary} />}
						style={playerStyles.iconButton}
						onPress={onPickAudio}
					/>
				) : null}
			</View>
			{ended ? null : <CenterToggle paused={paused} accent={colors.accent} onPress={onTogglePause} />}
			<View style={[playerStyles.bottomControls, { paddingBottom: insets.bottom + 12, ...horizontal }]}>
				<PlaybackTimeline
					clock={clock}
					streamStartTime={streamStartTime}
					markers={markers}
					shownDuration={shownDuration}
					ended={ended}
					onSkipMarker={onSkipMarker}
					onSeekCommit={onSeekCommit}
					onSeekCancel={onSeekCancel}
					onScrubStart={onScrubStart}
					onScrubEnd={onScrubEnd}
					insets={insets}
				/>
			</View>
		</View>
	);
}

function PlaybackTimeline({
	clock,
	streamStartTime,
	markers,
	shownDuration,
	ended,
	onSkipMarker,
	onSeekCommit,
	onSeekCancel,
	onScrubStart,
	onScrubEnd,
	insets,
}: {
	clock: PlaybackClock;
	streamStartTime: number;
	markers: readonly SkipMarker[];
	shownDuration: number;
	ended: boolean;
	onSkipMarker: (marker: SkipMarker) => void;
	onSeekCommit: (target: number) => void;
	onSeekCancel: () => void;
	onScrubStart?: () => void;
	onScrubEnd?: () => void;
	insets: ReturnType<typeof useSafeAreaInsets>;
}): ReactNode {
	const absolutePosition = streamStartTime + usePlaybackPosition(clock);
	const activeMarker = findActiveMarker(markers, absolutePosition);
	return (
		<>
			{activeMarker !== null && !ended ? (
				<View style={[playerStyles.skipButton, { right: Math.max(layout.screenX, insets.right) }]}>
					<AppButton label={t().playerSkip()} variant="tonal" onPress={() => onSkipMarker(activeMarker)} />
				</View>
			) : null}
			<View style={playerStyles.seekRow}>
				<Text style={playerStyles.timeLabel}>{formatTime(absolutePosition)}</Text>
				<Scrubber
					value={absolutePosition}
					max={shownDuration}
					onSeekCommit={onSeekCommit}
					onSeekCancel={onSeekCancel}
					onScrubStart={onScrubStart}
					onScrubEnd={onScrubEnd}
					accessibilityLabel={`${formatTime(absolutePosition)} / ${formatTime(shownDuration)}`}
					onAccessibilityIncrement={() => onSeekCommit(absolutePosition + SEEK_STEP_SECONDS)}
					onAccessibilityDecrement={() => onSeekCommit(absolutePosition - SEEK_STEP_SECONDS)}
				/>
				<Text style={playerStyles.timeLabel}>{formatTime(shownDuration)}</Text>
			</View>
		</>
	);
}
