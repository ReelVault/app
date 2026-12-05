import { useQueryClient } from "@tanstack/react-query";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams, useRouter } from "expo-router";
import { lockAsync, OrientationLock } from "expo-screen-orientation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { queryKeys } from "@/client/queries/query-keys";
import { NextEpisodeButton } from "@/components/player/next-episode-button";
import { PlayerControls } from "@/components/player/player-controls";
import { PlayerEndOverlay } from "@/components/player/player-end-overlay";
import { PlayerPickers } from "@/components/player/player-pickers";
import { playerStyles } from "@/components/player/player-styles";
import { PlayerSubtitleOverlay } from "@/components/player/player-subtitle-overlay";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { Screen } from "@/components/ui/screen";
import { createPlaybackClock, usePlaybackDuration } from "@/features/player/playback-clock";
import {
	clampSeekTarget,
	createTapTimer,
	handlePlayerTap,
	isSpuriousEnd,
	playNextEpisode,
	shownDurationFor,
	takeAutoSkipMarker,
} from "@/features/player/player-logic";
import { usePlaybackSession } from "@/features/player/use-playback-session";
import { VideoEngine } from "@/features/player/video-engine";
import type { EngineVideoRef } from "@/features/player/video-engine-types";
import { useProfilePreferences } from "@/features/settings/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { useTheme } from "@/lib/theme-context";

const CONTROLS_HIDE_DELAY_MS = 3500;

async function activateKeepAwakeSafely(): Promise<void> {
	try {
		await activateKeepAwakeAsync();
	} catch {
		noop();
	}
}

async function deactivateKeepAwakeSafely(): Promise<void> {
	try {
		await deactivateKeepAwake();
	} catch {
		noop();
	}
}

export default function PlayerScreen() {
	const { mediaFileId } = useLocalSearchParams<{ mediaFileId: string }>();
	const fileId = typeof mediaFileId === "string" ? mediaFileId : "";
	const [retryNonce, setRetryNonce] = useState(0);
	return <PlayerScreenContent key={`${fileId}:${retryNonce}`} fileId={fileId} onRetry={() => setRetryNonce((nonce) => nonce + 1)} />;
}

function PlayerScreenContent({ fileId, onRetry }: { fileId: string; onRetry: () => void }): ReactNode {
	const router = useRouter();
	const queryClient = useQueryClient();
	const playback = usePlaybackSession(fileId);
	const preferences = useProfilePreferences();
	const { colors } = useTheme();
	const { width: windowWidth } = useWindowDimensions();
	const videoRef = useRef<EngineVideoRef | null>(null);
	const [paused, setPaused] = useState(false);
	const [clock] = useState(createPlaybackClock);
	const engineDuration = usePlaybackDuration(clock);
	const [engineError, setEngineError] = useState<string | undefined>();
	const [pickerKind, setPickerKind] = useState<"audio" | "subtitles" | null>(null);
	const [ended, setEnded] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [lastInteractionAt, setLastInteractionAt] = useState(() => Date.now());
	const pausedRef = useRef(false);
	const resumeAppliedRef = useRef(false);
	const skippedMarkersRef = useRef<Set<string>>(new Set());
	const autoSkipRef = useRef<{ intro: boolean; credits: boolean; recap: boolean }>({ intro: false, credits: false, recap: false });
	const lastTapRef = useRef<{ time: number; side: "left" | "right" } | null>(null);
	const [tapTimer] = useState(createTapTimer);
	const insets = useSafeAreaInsets();

	const { reportPlayback, flushProgress, completePlayback, consumePendingSeekOnLoad, seekAbsolute, streamStartTime, subtitleDelayMs } =
		playback;
	const markers = playback.view?.markers;
	const nextEpisode = playback.view?.nextEpisode ?? null;
	const autoplayNext = Boolean(preferences.data?.autoplay);
	const mediaDuration = playback.view?.mediaFile.duration;
	const shownDuration = shownDurationFor(mediaDuration, engineDuration);

	useEffect(() => {
		detach(activateKeepAwakeSafely());
		return () => {
			detach(deactivateKeepAwakeSafely());
		};
	}, []);

	const bumpInteraction = useCallback((): void => {
		setLastInteractionAt(Date.now());
	}, []);

	useEffect(() => {
		pausedRef.current = paused;
	}, [paused]);

	useEffect(() => {
		autoSkipRef.current = {
			intro: preferences.data?.autoSkipIntro ?? false,
			credits: preferences.data?.autoSkipCredits ?? false,
			recap: preferences.data?.autoSkipRecap ?? false,
		};
	}, [preferences.data]);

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

	const handleLoad = useCallback(
		(durationSeconds: number) => {
			clock.setDuration(durationSeconds);
			const pending = consumePendingSeekOnLoad();
			if (pending !== null) {
				videoRef.current?.seek(pending);
				clock.setPosition(pending);
			}
		},
		[clock, consumePendingSeekOnLoad],
	);

	const handleProgress = useCallback(
		(positionSeconds: number, durationSeconds: number) => {
			clock.setPosition(positionSeconds);
			if (durationSeconds > 0) clock.setDuration(durationSeconds);
			const absolute = streamStartTime + positionSeconds;
			reportPlayback(absolute, durationSeconds, pausedRef.current);
			const marker = takeAutoSkipMarker(markers ?? [], absolute, skippedMarkersRef.current, autoSkipRef.current);
			if (marker !== null) {
				detach(
					(async () => {
						try {
							const result = await seekAbsolute(marker.endSeconds);
							videoRef.current?.seek(result.localOffset);
							clock.setPosition(result.localOffset);
						} catch {
							noop();
						}
					})(),
				);
			}
		},
		[clock, markers, reportPlayback, seekAbsolute, streamStartTime],
	);

	const handleEngineError = useCallback((message: string) => {
		setEngineError(message);
	}, []);

	const applySeek = useCallback(
		(targetSeconds: number) => {
			const clamped = clampSeekTarget(targetSeconds, shownDuration);
			bumpInteraction();
			detach(
				(async () => {
					try {
						const result = await seekAbsolute(clamped);
						if (result.reusedBuffer) {
							videoRef.current?.seek(result.localOffset);
						}
						clock.setPosition(result.localOffset);
					} catch {
						noop();
					}
				})(),
			);
		},
		[bumpInteraction, clock, seekAbsolute, shownDuration],
	);

	const seekBy = useCallback(
		(deltaSeconds: number) => {
			applySeek(streamStartTime + clock.getPosition() + deltaSeconds);
		},
		[applySeek, clock, streamStartTime],
	);

	const readCurrentSeconds = useCallback((): number => streamStartTime + clock.getPosition(), [clock, streamStartTime]);

	useEffect(() => {
		if (resumeAppliedRef.current || engineDuration <= 0 || playback.seekTarget <= 0) return;
		resumeAppliedRef.current = true;
		videoRef.current?.seek(playback.seekTarget);
		clock.setPosition(playback.seekTarget);
	}, [clock, engineDuration, playback.seekTarget]);

	const finishAndClose = useCallback(() => {
		completePlayback();
		detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
		router.back();
	}, [completePlayback, queryClient, router]);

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
	}, [autoplayNext, completePlayback, nextEpisode, queryClient, readCurrentSeconds, router, shownDuration]);

	const togglePause = useCallback((): void => {
		const next = !pausedRef.current;
		pausedRef.current = next;
		setPaused(next);
		setControlsVisible(true);
		bumpInteraction();
		if (next) flushProgress();
	}, [bumpInteraction, flushProgress]);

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

	if (playback.session === undefined) {
		return (
			<View style={[playerStyles.container, playerStyles.centerMessage]}>
				<ActivityIndicator color={colors.accent} size="large" />
				<AppText variant="caption">{t().loadingGeneric()}</AppText>
			</View>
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
				onEnd={handleEnd}
				onError={handleEngineError}
			/>
			<AppPressable style={playerStyles.tapLayer} onPress={(event) => handleTapLayer(event.nativeEvent.locationX)} />
			{controlsVisible ? (
				<PlayerControls
					fileId={fileId}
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
					markers={markers ?? []}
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
			<PlayerPickers playback={playback} pickerKind={pickerKind} onClose={() => setPickerKind(null)} />
		</View>
	);
}
