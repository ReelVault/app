import { useQueryClient } from "@tanstack/react-query";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams, useRouter } from "expo-router";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, findNodeHandle, StyleSheet, View } from "react-native";
import { queryKeys } from "@/client/queries/query-keys";
import { createPlaybackClock, usePlaybackDuration } from "@/features/player/playback-clock";
import {
	clampSeekTarget,
	findActiveMarker,
	formatTime,
	isNearEnd,
	playNextEpisode,
	SEEK_STEP_SECONDS,
	type SkipMarker,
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
import { overlay } from "@/lib/theme";
import { TvPlayerControls, TvSeekToast } from "@/tv/player/tv-player-controls";
import {
	controlDefaultFocus,
	controlFocusRows,
	moveFocus,
	optionFocusId,
	pickerFocusRows,
	resolveFocus,
	TV_FOCUS,
} from "@/tv/player/tv-player-focus";
import { pickerPanelFor, type TvPickerKind } from "@/tv/player/tv-player-options";
import { TvPlayerPanel } from "@/tv/player/tv-player-panel";
import { decideTvRemoteCommand, type TvPlayerCommand } from "@/tv/player/tv-player-remote";
import { TvSkipPrompts } from "@/tv/player/tv-skip-button";
import { TvSubtitleOverlay } from "@/tv/player/tv-subtitle-overlay";
import { useTvControlsVisibility } from "@/tv/player/use-tv-controls-visibility";
import { useTvBackPress, useTvRemoteKeys } from "@/tv/player/use-tv-player-input";
import { TvButton } from "@/tv/ui/tv-button";
import { TvStatePanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors } from "@/tv/ui/tv-theme";

const SEEK_TOAST_MS = 1200;
const SPURIOUS_END_MARGIN_SECONDS = 20;
const NO_MARKERS: readonly SkipMarker[] = [];

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: overlay.black,
	},
	loading: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 16,
		backgroundColor: tvColors.background,
	},
});

interface AutoSkipPreferences {
	intro: boolean;
	credits: boolean;
	recap: boolean;
}

interface SeekToast {
	label: string;
	time: string;
}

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

export default function TvPlayerScreen() {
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
	const videoRef = useRef<EngineVideoRef | null>(null);
	const [clock] = useState(createPlaybackClock);
	const engineDuration = usePlaybackDuration(clock);
	const [paused, setPaused] = useState(false);
	const [ended, setEnded] = useState(false);
	const [engineError, setEngineError] = useState<string | undefined>();
	const [picker, setPicker] = useState<TvPickerKind | null>(null);
	const [focusedId, setFocusedId] = useState<string | null>(null);
	const [seekToast, setSeekToast] = useState<SeekToast | null>(null);
	const {
		visible: visibleControls,
		reveal: revealControls,
		hide: hideControls,
	} = useTvControlsVisibility(paused || ended || picker !== null);
	const controlsShown = visibleControls && picker === null;
	const [surfaceTag, setSurfaceTag] = useState<number | undefined>();
	const attachSurface = useCallback((node: Parameters<typeof findNodeHandle>[0]) => {
		setSurfaceTag(node === null ? undefined : (findNodeHandle(node) ?? undefined));
	}, []);
	const pausedRef = useRef(false);
	const resumeAppliedRef = useRef(false);
	const skippedMarkersRef = useRef<Set<string>>(new Set());
	const autoSkipRef = useRef<AutoSkipPreferences>({ intro: false, credits: false, recap: false });
	const { reportPlayback, flushProgress, completePlayback, consumePendingSeekOnLoad, seekAbsolute, streamStartTime, subtitleDelayMs } =
		playback;
	const markers = playback.view?.markers ?? NO_MARKERS;
	const nextEpisode = playback.view?.nextEpisode ?? null;
	const autoplayNext = Boolean(preferences.data?.autoplay);
	const shownDuration = shownDurationFor(playback.view?.mediaFile.duration, engineDuration);
	const mediaTitle = playback.view?.metadata.title ?? null;
	const episode = playback.view?.episode ?? null;
	const episodeLabel = episode?.episodeNumber === undefined ? null : t().detailsEpisodeLabel(episode.episodeNumber, episode.title ?? null);
	const audioStreams = playback.view?.mediaFile.audioStreams ?? [];
	const subtitleTracks = playback.view?.subtitles ?? [];
	const playerReady = playback.error === undefined && engineError === undefined && playback.session !== undefined;

	useEffect(() => {
		detach(activateKeepAwakeSafely());
		return () => {
			detach(deactivateKeepAwakeSafely());
		};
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
		if (seekToast === null) return noop;
		const timer = setTimeout(() => {
			setSeekToast(null);
		}, SEEK_TOAST_MS);
		return () => {
			clearTimeout(timer);
		};
	}, [seekToast]);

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
			const marker = takeAutoSkipMarker(markers, absolute, skippedMarkersRef.current, autoSkipRef.current);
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

	const readCurrentSeconds = useCallback((): number => streamStartTime + clock.getPosition(), [clock, streamStartTime]);

	const readSkipActive = useCallback(
		(): boolean => !ended && findActiveMarker(markers, readCurrentSeconds()) !== null,
		[ended, markers, readCurrentSeconds],
	);

	const readNextVisible = useCallback(
		(): boolean => !ended && isNearEnd(shownDuration, nextEpisode, readCurrentSeconds()),
		[ended, nextEpisode, readCurrentSeconds, shownDuration],
	);

	const skipVisible = useSyncExternalStore(clock.subscribe, readSkipActive);
	const nextVisible = useSyncExternalStore(clock.subscribe, readNextVisible);

	const applySeek = useCallback(
		(targetSeconds: number) => {
			const clamped = clampSeekTarget(targetSeconds, shownDuration);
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
		[clock, seekAbsolute, shownDuration],
	);

	const seekByWithToast = useCallback(
		(deltaSeconds: number) => {
			const target = readCurrentSeconds() + deltaSeconds;
			applySeek(target);
			setSeekToast({
				label: deltaSeconds < 0 ? t().playerSeekBack() : t().playerSeekForward(),
				time: formatTime(clampSeekTarget(target, shownDuration)),
			});
		},
		[applySeek, readCurrentSeconds, shownDuration],
	);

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

	const playNext = useCallback(() => {
		playNextEpisode(router, nextEpisode);
	}, [nextEpisode, router]);

	const handleEnd = useCallback(() => {
		if (shownDuration > 0 && readCurrentSeconds() < shownDuration - SPURIOUS_END_MARGIN_SECONDS) return;
		setEnded(true);
		setPaused(true);
		setFocusedId(null);
		revealControls();
		completePlayback();
		detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
		if (autoplayNext && nextEpisode !== null) {
			router.replace(`/player/${nextEpisode.mediaFileId}`);
		}
	}, [autoplayNext, completePlayback, nextEpisode, queryClient, readCurrentSeconds, revealControls, router, shownDuration]);

	const setPlayback = useCallback(
		(next: boolean): void => {
			if (ended) return;
			pausedRef.current = next;
			setPaused(next);
			if (next) flushProgress();
		},
		[ended, flushProgress],
	);

	const showControls = useCallback((): void => {
		if (!visibleControls) setFocusedId(null);
		revealControls();
	}, [revealControls, visibleControls]);

	const togglePause = useCallback((): void => {
		setPlayback(!pausedRef.current);
		showControls();
	}, [setPlayback, showControls]);

	const skipMarker = useCallback(
		(marker: SkipMarker): void => {
			skippedMarkersRef.current.add(marker.id);
			applySeek(marker.endSeconds);
		},
		[applySeek],
	);

	const activatePrompt = useCallback((): void => {
		const marker = readSkipActive() ? findActiveMarker(markers, readCurrentSeconds()) : null;
		if (marker !== null) {
			skipMarker(marker);
			return;
		}
		if (readNextVisible()) playNext();
	}, [markers, playNext, readCurrentSeconds, readNextVisible, readSkipActive, skipMarker]);

	const closePicker = useCallback((): void => {
		setPicker(null);
		showControls();
	}, [showControls]);

	const pickerContent = picker === null ? null : pickerPanelFor(picker, playback, closePicker);
	const selectedOption = pickerContent?.options.find((option) => option.selected);
	const controlRows = controlFocusRows({
		ended,
		hasNext: nextEpisode !== null,
		showSubtitles: subtitleTracks.length > 0,
		showAudio: audioStreams.length > 1,
		skipVisible,
		promptNextVisible: nextVisible,
	});
	const focusRows =
		pickerContent !== null ? pickerFocusRows(pickerContent.options.map((option) => optionFocusId(option.key))) : controlRows;
	const focusFallback =
		pickerContent !== null ? optionFocusId(selectedOption?.key ?? pickerContent.options.at(0)?.key ?? "") : controlDefaultFocus(ended);
	const effectiveFocus = controlsShown || pickerContent !== null ? resolveFocus(focusRows, focusedId, focusFallback) : null;

	const activateFocus = useCallback(
		(id: string | null): void => {
			if (id === null) return;
			if (id === TV_FOCUS.play || id === TV_FOCUS.bar) togglePause();
			else if (id === TV_FOCUS.seekBack) seekByWithToast(-SEEK_STEP_SECONDS);
			else if (id === TV_FOCUS.seekForward) seekByWithToast(SEEK_STEP_SECONDS);
			else if (id === TV_FOCUS.subtitles) setPicker("subtitles");
			else if (id === TV_FOCUS.audio) setPicker("audio");
			else if (id === TV_FOCUS.nextEpisode || id === TV_FOCUS.promptNext) playNext();
			else if (id === TV_FOCUS.skip) {
				const marker = readSkipActive() ? findActiveMarker(markers, readCurrentSeconds()) : null;
				if (marker !== null) skipMarker(marker);
			} else if (id === TV_FOCUS.endPrimary) {
				if (nextEpisode !== null) playNext();
				else onRetry();
			} else if (id === TV_FOCUS.endBack) finishAndClose();
			else pickerContent?.options.find((option) => optionFocusId(option.key) === id)?.onSelect();
		},
		[
			finishAndClose,
			markers,
			nextEpisode,
			onRetry,
			pickerContent,
			playNext,
			readCurrentSeconds,
			readSkipActive,
			seekByWithToast,
			skipMarker,
			togglePause,
		],
	);

	const handleRemoteKey = useCallback(
		(eventType: string): void => {
			if (!playerReady) return;
			const command: TvPlayerCommand = decideTvRemoteCommand(eventType, {
				controlsVisible: controlsShown,
				panelOpen: picker !== null,
				focusedId: effectiveFocus,
				promptAvailable: skipVisible || nextVisible,
			});
			if (command.kind === "move") setFocusedId(moveFocus(focusRows, effectiveFocus, command.direction));
			else if (command.kind === "seek") seekByWithToast(command.deltaSeconds);
			else if (command.kind === "togglePause") togglePause();
			else if (command.kind === "play") setPlayback(false);
			else if (command.kind === "pause") setPlayback(true);
			else if (command.kind === "activatePrompt") activatePrompt();
			else if (command.kind === "activateFocus") activateFocus(effectiveFocus);
			else if (command.kind === "reveal") showControls();
			if (command.kind !== "reveal" && controlsShown) revealControls();
		},
		[
			activateFocus,
			activatePrompt,
			controlsShown,
			effectiveFocus,
			focusRows,
			nextVisible,
			picker,
			playerReady,
			revealControls,
			seekByWithToast,
			setPlayback,
			showControls,
			skipVisible,
			togglePause,
		],
	);

	useTvRemoteKeys(handleRemoteKey);

	useTvBackPress(() => {
		if (picker !== null) {
			closePicker();
			return true;
		}
		if (visibleControls) {
			hideControls();
			return true;
		}
		router.back();
		return true;
	});

	if (playback.error !== undefined || engineError !== undefined) {
		return (
			<TvStatePanel icon={TriangleAlert} title={t().playerStartFailed()} message={playback.error ?? engineError ?? t().playerStartFailed()}>
				<TvButton label={t().goBack()} onPress={() => router.back()} />
				<TvButton primary label={t().playerRetry()} onPress={onRetry} />
			</TvStatePanel>
		);
	}

	if (playback.session === undefined) {
		return (
			<View style={styles.loading}>
				<ActivityIndicator color={tvColors.accent} size="large" />
				<TvText variant="body">{t().loadingGeneric()}</TvText>
			</View>
		);
	}

	return (
		<View style={styles.root}>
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
			<View
				ref={attachSurface}
				focusable
				nextFocusUp={surfaceTag}
				nextFocusDown={surfaceTag}
				nextFocusLeft={surfaceTag}
				nextFocusRight={surfaceTag}
				style={StyleSheet.absoluteFill}
			/>
			{controlsShown ? (
				<TvPlayerControls
					title={mediaTitle}
					episodeLabel={episodeLabel}
					paused={paused}
					ended={ended}
					clock={clock}
					streamStartTime={streamStartTime}
					shownDuration={shownDuration}
					markers={markers}
					showSubtitles={subtitleTracks.length > 0}
					showAudio={audioStreams.length > 1}
					hasNext={nextEpisode !== null}
					focusedId={effectiveFocus}
				/>
			) : null}
			<TvSubtitleOverlay
				clock={clock}
				streamStartTime={streamStartTime}
				cues={playback.cues}
				subtitlesVisible={playback.subtitlesVisible}
				subtitleDelayMs={subtitleDelayMs}
				raised={controlsShown}
			/>
			<TvSkipPrompts skipVisible={skipVisible} nextVisible={nextVisible} raised={controlsShown} focusedId={effectiveFocus} />
			{seekToast !== null ? <TvSeekToast label={seekToast.label} time={seekToast.time} /> : null}
			{pickerContent !== null ? (
				<TvPlayerPanel title={pickerContent.title} options={pickerContent.options} focusedId={effectiveFocus} />
			) : null}
		</View>
	);
}
