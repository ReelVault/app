import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import type { OrientationLock } from "expo-screen-orientation";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { endPlayback } from "@/common/features/player/playback-invalidations";
import { playerLoadingVisible } from "@/common/features/player/player-layout";
import {
	clampSeekTarget,
	controlsHeldByInteraction,
	createTapTimer,
	formatTime,
	handlePlayerTap,
	playNextEpisode,
	textSubtitles,
} from "@/common/features/player/player-logic";
import { usePlayerPlaybackActions } from "@/common/features/player/use-playback-actions";
import { usePlaybackCommands } from "@/common/features/player/use-playback-commands";
import { usePlayerScreen } from "@/common/features/player/use-player-screen";
import { VideoEngine } from "@/common/features/player/video-engine";
import { t } from "@/common/i18n/messages";
import { backOr } from "@/common/lib/back-or";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import {
	currentPlayerOrientation,
	lockPlayerLandscape,
	restorePlayerOrientation,
} from "@/platforms/phone/features/player/player-orientation";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { NextEpisodeButton } from "@/platforms/phone/ui/player/next-episode-button";
import { PlayerControls } from "@/platforms/phone/ui/player/player-controls";
import { PlayerEndOverlay } from "@/platforms/phone/ui/player/player-end-overlay";
import { PlayerPickers } from "@/platforms/phone/ui/player/player-pickers";
import { playerStyles } from "@/platforms/phone/ui/player/player-styles";
import { PlayerSubtitleOverlay } from "@/platforms/phone/ui/player/player-subtitle-overlay";
import { Screen } from "@/platforms/phone/ui/screen";

const CONTROLS_HIDE_DELAY_MS = 3500;

function PlayerLoadingOverlay(): ReactNode {
	const { colors } = useTheme();
	return (
		<View pointerEvents="none" style={playerStyles.loadingOverlay}>
			<ActivityIndicator color={colors.accent} size="large" />
			<AppText variant="caption">{t().loadingGeneric()}</AppText>
		</View>
	);
}

export default function PlayerScreen() {
	const { mediaFileId } = useLocalSearchParams<{ mediaFileId: string }>();
	const fileId = typeof mediaFileId === "string" ? mediaFileId : "";
	const [retryNonce, setRetryNonce] = useState(0);
	return <PlayerScreenContent key={`${fileId}:${retryNonce}`} fileId={fileId} onRetry={() => setRetryNonce((nonce) => nonce + 1)} />;
}

function PlayerScreenContent({ fileId, onRetry }: { fileId: string; onRetry: () => void }): ReactNode {
	const queryClient = useQueryClient();
	const {
		router,
		playback,
		preferences,
		videoRef,
		clock,
		paused,
		setPaused,
		ended,
		setEnded,
		engineError,
		engineBuffering,
		handleBufferingChange,
		markers,
		chapters,
		nextEpisode,
		autoplayNext,
		shownDuration,
		flushProgress,
		completePlayback,
		streamStartTime,
		subtitleDelayMs,
		pausedRef,
		skippedMarkersRef,
		handleLoad,
		handleProgress,
		handleEngineError,
		readCurrentSeconds,
		applySeek: seekTo,
		finishAndClose,
	} = usePlayerScreen(fileId);
	const { width: windowWidth } = useWindowDimensions();
	const [pickerKind, setPickerKind] = useState<"audio" | "subtitles" | null>(null);
	const [scrubbing, setScrubbing] = useState(false);
	const [chaptersOpen, setChaptersOpen] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [lastInteractionAt, setLastInteractionAt] = useState(() => Date.now());
	const lastTapRef = useRef<{ time: number; side: "left" | "right" } | null>(null);
	const [tapTimer] = useState(createTapTimer);
	const insets = useSafeAreaInsets();

	const bumpInteraction = useCallback((): void => {
		setLastInteractionAt(Date.now());
	}, []);

	useEffect(() => {
		if (!controlsVisible || controlsHeldByInteraction({ paused, ended, scrubbing, pickerOpen: pickerKind !== null, chaptersOpen })) {
			return noop;
		}
		const hideAfter = Math.max(500, CONTROLS_HIDE_DELAY_MS - (Date.now() - lastInteractionAt));
		const timer = setTimeout(() => {
			setControlsVisible(false);
		}, hideAfter);
		return () => {
			clearTimeout(timer);
		};
	}, [controlsVisible, paused, ended, scrubbing, pickerKind, chaptersOpen, lastInteractionAt]);

	useEffect(() => {
		const lifecycle = { disposed: false, locked: false };
		const isDisposed = (): boolean => lifecycle.disposed;
		let previous: OrientationLock | undefined;
		const enter = async (): Promise<void> => {
			const captured = await currentPlayerOrientation();
			if (isDisposed()) return;
			previous = captured;
			const didLock = await lockPlayerLandscape();
			lifecycle.locked = didLock;
			if (didLock && isDisposed()) await restorePlayerOrientation(previous);
		};
		detach(enter());
		return () => {
			lifecycle.disposed = true;
			tapTimer.clear();
			if (lifecycle.locked) detach(restorePlayerOrientation(previous));
		};
	}, [tapTimer]);

	const applySeek = useCallback(
		(targetSeconds: number) => {
			bumpInteraction();
			seekTo(targetSeconds);
		},
		[bumpInteraction, seekTo],
	);

	const seekBy = useCallback(
		(deltaSeconds: number) => {
			const target = streamStartTime + clock.getPosition() + deltaSeconds;
			applySeek(target);
			showToast(
				`${deltaSeconds < 0 ? t().playerSeekBack() : t().playerSeekForward()} ${formatTime(clampSeekTarget(target, shownDuration))}`,
			);
		},
		[applySeek, clock, shownDuration, streamStartTime],
	);

	const handleScrubStart = useCallback((): void => {
		setScrubbing(true);
	}, []);

	const handleScrubEnd = useCallback((): void => {
		setScrubbing(false);
	}, []);

	const handleChaptersSheetOpenChange = useCallback(
		(open: boolean) => {
			setChaptersOpen(open);
			if (!open) bumpInteraction();
		},
		[bumpInteraction],
	);

	const closePicker = useCallback((): void => {
		setPickerKind(null);
		bumpInteraction();
	}, [bumpInteraction]);

	const handleEnd = useCallback(() => {
		detach(
			endPlayback({
				client: queryClient,
				metadataId: playback.mediaFile?.metadataId,
				shownDuration,
				currentSeconds: readCurrentSeconds(),
				setEnded,
				setPaused,
				onEnd: () => setControlsVisible(true),
				completePlayback,
				autoplayNext,
				nextEpisode,
				playNext: () => {
					if (nextEpisode !== null) router.replace(`/player/${nextEpisode.mediaFileId}`);
				},
			}),
		);
	}, [
		autoplayNext,
		completePlayback,
		nextEpisode,
		playback.mediaFile?.metadataId,
		queryClient,
		readCurrentSeconds,
		router,
		setEnded,
		setPaused,
		shownDuration,
	]);

	const onVideoEnd = useCallback(() => {
		if (playback.session !== undefined) handleEnd();
	}, [handleEnd, playback.session]);

	const onVideoError = useCallback(
		(message: string) => {
			if (playback.session !== undefined) handleEngineError(message);
		},
		[handleEngineError, playback.session],
	);

	const togglePause = useCallback((): void => {
		const next = !pausedRef.current;
		pausedRef.current = next;
		setPaused(next);
		setControlsVisible(true);
		bumpInteraction();
		if (next) flushProgress();
	}, [bumpInteraction, flushProgress, pausedRef, setPaused]);

	const { setPlayback, stopPlayback } = usePlayerPlaybackActions({ router, ended, pausedRef, setPaused, flushProgress });

	usePlaybackCommands({
		sessionId: ended ? undefined : playback.session?.sessionId,
		setPlayback,
		stopPlayback,
		applySeek: seekTo,
		readCurrentSeconds,
		videoRef,
	});

	const handleTapLayer = useCallback(
		(locationX: number): void => {
			handlePlayerTap({
				locationX,
				windowWidth,
				lastTapRef,
				tapTimer,
				seekBy,
				setControlsVisible,
				bumpInteraction,
			});
		},
		[bumpInteraction, seekBy, tapTimer, windowWidth],
	);

	const audioStreams = playback.mediaFile?.audioStreams ?? [];
	const subtitleTracks = textSubtitles(playback.subtitles);

	if (playback.error !== undefined || engineError !== undefined) {
		return (
			<Screen bleed>
				<View style={playerStyles.centerMessage}>
					<AppText variant="error">{playback.error ?? engineError}</AppText>
					<View style={playerStyles.endActions}>
						<AppButton label={t().goBack()} variant="ghost" onPress={() => backOr(router, "/(main)/home")} />
						<AppButton label={t().playerRetry()} onPress={onRetry} />
					</View>
				</View>
			</Screen>
		);
	}

	return (
		<View style={playerStyles.container}>
			<StatusBar hidden />
			<VideoEngine
				uri={playback.playlistUrl}
				headers={playback.requestHeaders}
				paused={paused}
				videoRef={videoRef}
				onLoad={handleLoad}
				onProgress={handleProgress}
				onEnd={onVideoEnd}
				onError={onVideoError}
				onBufferingChange={handleBufferingChange}
			/>
			<AppPressable
				style={playerStyles.tapLayer}
				pressedScale={1}
				onPress={(event) => handleTapLayer(event.nativeEvent.locationX)}
				accessibilityLabel={t().playerToggleControls()}
			/>
			{controlsVisible ? (
				<PlayerControls
					chapters={chapters}
					onSeek={applySeek}
					onBack={() => backOr(router, "/(main)/home")}
					onPickSubtitles={() => setPickerKind("subtitles")}
					onPickAudio={() => setPickerKind("audio")}
					subtitleCount={subtitleTracks.length}
					audioCount={audioStreams.length}
					paused={paused}
					onTogglePause={togglePause}
					ended={ended}
					clock={clock}
					streamStartTime={streamStartTime}
					markers={markers}
					onSkipMarker={(marker) => {
						skippedMarkersRef.current.add(marker.id);
						applySeek(marker.endSeconds);
					}}
					shownDuration={shownDuration}
					onSeekCommit={applySeek}
					onSeekCancel={bumpInteraction}
					onScrubStart={handleScrubStart}
					onScrubEnd={handleScrubEnd}
					onChaptersSheetOpenChange={handleChaptersSheetOpenChange}
					insets={insets}
				/>
			) : null}
			<PlayerSubtitleOverlay
				clock={clock}
				streamStartTime={streamStartTime}
				cues={playback.cues}
				subtitlesVisible={playback.subtitlesVisible}
				subtitleDelayMs={subtitleDelayMs}
				preferences={preferences.data}
			/>
			{ended ? (
				<PlayerEndOverlay
					nextEpisode={nextEpisode}
					onNext={() => playNextEpisode(router, nextEpisode)}
					onClose={finishAndClose}
					onReplay={onRetry}
				/>
			) : null}
			<NextEpisodeButton
				clock={clock}
				streamStartTime={streamStartTime}
				shownDuration={shownDuration}
				nextEpisode={nextEpisode}
				ended={ended}
				controlsVisible={controlsVisible}
				onPress={() => playNextEpisode(router, nextEpisode)}
				insets={insets}
			/>
			{playerLoadingVisible({ sessionReady: playback.session !== undefined, buffering: engineBuffering, hasError: false }) ? (
				<PlayerLoadingOverlay />
			) : null}
			<PlayerPickers playback={playback} pickerKind={pickerKind} onClose={closePicker} />
		</View>
	);
}
