import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { lockAsync, OrientationLock } from "expo-screen-orientation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { queryKeys } from "@/common/api/queries/query-keys";
import { createTapTimer, handlePlayerTap, isSpuriousEnd, playNextEpisode } from "@/common/features/player/player-logic";
import { usePlayerScreen } from "@/common/features/player/use-player-screen";
import { VideoEngine } from "@/common/features/player/video-engine";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { NextEpisodeButton } from "@/platforms/phone/ui/player/next-episode-button";
import { PlayerControls } from "@/platforms/phone/ui/player/player-controls";
import { PlayerEndOverlay } from "@/platforms/phone/ui/player/player-end-overlay";
import { PlayerPickers } from "@/platforms/phone/ui/player/player-pickers";
import { playerStyles } from "@/platforms/phone/ui/player/player-styles";
import { PlayerSubtitleOverlay } from "@/platforms/phone/ui/player/player-subtitle-overlay";
import { Screen } from "@/platforms/phone/ui/screen";

const CONTROLS_HIDE_DELAY_MS = 3500;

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
	const { colors } = useTheme();
	const { width: windowWidth } = useWindowDimensions();
	const [pickerKind, setPickerKind] = useState<"audio" | "subtitles" | null>(null);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [lastInteractionAt, setLastInteractionAt] = useState(() => Date.now());
	const lastTapRef = useRef<{ time: number; side: "left" | "right" } | null>(null);
	const [tapTimer] = useState(createTapTimer);
	const insets = useSafeAreaInsets();

	const bumpInteraction = useCallback((): void => {
		setLastInteractionAt(Date.now());
	}, []);

	useEffect(() => {
		if (!controlsVisible || paused || ended) return noop;
		const hideAfter = Math.max(500, CONTROLS_HIDE_DELAY_MS - (Date.now() - lastInteractionAt));
		const timer = setTimeout(() => {
			setControlsVisible(false);
		}, hideAfter);
		return () => {
			clearTimeout(timer);
		};
	}, [controlsVisible, paused, ended, lastInteractionAt]);

	useEffect(() => {
		detach(lockAsync(OrientationLock.LANDSCAPE));
		return () => {
			detach(lockAsync(OrientationLock.PORTRAIT_UP));
			tapTimer.clear();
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
			applySeek(streamStartTime + clock.getPosition() + deltaSeconds);
		},
		[applySeek, clock, streamStartTime],
	);

	const handleEnd = useCallback(() => {
		if (isSpuriousEnd(shownDuration, readCurrentSeconds())) return;
		setEnded(true);
		setPaused(true);
		setControlsVisible(true);
		completePlayback();
		detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
		if (autoplayNext && nextEpisode !== null) {
			router.replace(`/player/${nextEpisode.mediaFileId}`);
		}
	}, [autoplayNext, completePlayback, nextEpisode, queryClient, readCurrentSeconds, router, setEnded, setPaused, shownDuration]);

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

	const audioStreams = playback.view?.mediaFile.audioStreams ?? [];
	const subtitleTracks = playback.view?.subtitles ?? [];

	if (playback.error !== undefined || engineError !== undefined) {
		return (
			<Screen bleed>
				<View style={playerStyles.centerMessage}>
					<AppText variant="error">{playback.error ?? engineError}</AppText>
					<View style={playerStyles.endActions}>
						<AppButton label={t().goBack()} variant="ghost" onPress={() => router.back()} />
						<AppButton label={t().playerRetry()} onPress={onRetry} />
					</View>
				</View>
			</Screen>
		);
	}

	return (
		<View style={playerStyles.container}>
			<VideoEngine
				uri={playback.playlistUrl}
				headers={playback.requestHeaders}
				paused={paused}
				selectedTextTrackIndex={playback.embeddedSubtitleStreamIndex}
				videoRef={videoRef}
				onLoad={handleLoad}
				onProgress={handleProgress}
				onEnd={onVideoEnd}
				onError={onVideoError}
			/>
			<AppPressable style={playerStyles.tapLayer} onPress={(event) => handleTapLayer(event.nativeEvent.locationX)} />
			{controlsVisible ? (
				<PlayerControls
					chapters={chapters}
					readCurrentSeconds={readCurrentSeconds}
					onSeek={applySeek}
					onBack={() => router.back()}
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
			/>
			{playback.session === undefined ? (
				<View
					pointerEvents="none"
					style={{
						position: "absolute",
						top: 0,
						right: 0,
						bottom: 0,
						left: 0,
						alignItems: "center",
						justifyContent: "center",
						gap: spacing.md,
					}}
				>
					<ActivityIndicator color={colors.accent} size="large" />
					<AppText variant="caption">{t().loadingGeneric()}</AppText>
				</View>
			) : null}
			<PlayerPickers playback={playback} pickerKind={pickerKind} onClose={() => setPickerKind(null)} />
		</View>
	);
}
