import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import X from "lucide-react-native/icons/x";
import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { queuePlaybackProgress } from "@/common/api/outbox-runtime";
import {
	clearOfflinePosition,
	listOfflineCopies,
	loadOfflinePosition,
	offlineFileFor,
	saveOfflinePosition,
} from "@/common/features/downloads/offline-files";
import { isSafeOfflineJobId, restoreOfflinePosition } from "@/common/features/downloads/offline-index";
import { createPlaybackClock, type PlaybackClock, usePlaybackDuration, usePlaybackPosition } from "@/common/features/player/playback-clock";
import { formatTime } from "@/common/features/player/player-logic";
import { activateKeepAwakeSafely, deactivateKeepAwakeSafely } from "@/common/features/player/use-player-screen";
import { VideoEngine } from "@/common/features/player/video-engine";
import type { EngineVideoRef } from "@/common/features/player/video-engine-types";
import { t } from "@/common/i18n/messages";
import { backOr } from "@/common/lib/back-or";
import { detach } from "@/common/lib/detach";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, radius, spacing } from "@/platforms/phone/ui/tokens";

// Stable reference: a fresh object per render would make VideoEngine reload the source on every progress tick.
const NO_HEADERS: Record<string, string> = {};

const SEEK_STEP_SECONDS = 10;
const AUTO_HIDE_MS = 4_000;
const POSITION_SAVE_INTERVAL_MS = 5_000;

type Availability = "checking" | "ready" | "missing";

function clockLabel(current: number, total: number): string {
	return `${formatTime(current)} / ${formatTime(total)}`;
}

/** The only subscriber to the position tick, so playback re-renders this label and not the screen. */
function ClockLabel({ clock }: { clock: PlaybackClock }): ReactNode {
	const position = usePlaybackPosition(clock);
	const duration = usePlaybackDuration(clock);
	return <AppText variant="label">{clockLabel(position, duration)}</AppText>;
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: overlay.black,
	},
	fill: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	topBar: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		paddingHorizontal: spacing.lg,
		paddingBottom: spacing.md,
	},
	center: {
		...rowStyle({ gap: "xl", align: "center", justify: "center" }),
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	bottomBar: {
		position: "absolute",
		bottom: 0,
		left: 0,
		right: 0,
		alignItems: "center",
		paddingBottom: spacing.xxl,
	},
	round: {
		width: 56,
		height: 56,
		borderRadius: radius.lg,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: overlay.medium,
	},
	message: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		padding: spacing.xl,
		gap: spacing.lg,
	},
});

export default function OfflinePlayerScreen() {
	const { jobId } = useLocalSearchParams<{ jobId: string }>();
	const id = typeof jobId === "string" ? jobId : "";
	// Remount per copy so a changed deep-link id starts from a clean player state.
	return <OfflinePlayerForJob key={id} jobId={id} />;
}

function PlayStateIcon({ ended, paused, color }: { ended: boolean; paused: boolean; color: string }): ReactNode {
	if (ended) return <RotateCcw size={iconSize.lg} color={color} />;
	if (paused) return <Play size={iconSize.xl} color={color} />;
	return <Pause size={iconSize.xl} color={color} />;
}

interface OfflineSource {
	availability: Availability;
	uri: string | null;
	mediaFileId: string | undefined;
	owner: string | undefined;
	savedPositionRef: RefObject<number | null>;
}

function useOfflineSource(id: string): OfflineSource {
	const [availability, setAvailability] = useState<Availability>(() => (isSafeOfflineJobId(id) ? "checking" : "missing"));
	const [uri, setUri] = useState<string | null>(null);
	const [mediaFileId, setMediaFileId] = useState<string | undefined>();
	const [owner, setOwner] = useState<string | undefined>();
	const savedPositionRef = useRef<number | null>(null);

	// A deep link plays only a copy the offline index owns (listing the copies also restores
	// an interrupted replacement), and only for an id that names one file in the offline folder.
	useEffect(() => {
		const cancelled = { value: false };
		const isCancelled = (): boolean => cancelled.value;
		if (!isSafeOfflineJobId(id)) {
			return () => {
				cancelled.value = true;
			};
		}
		detach(
			(async () => {
				try {
					const copies = await listOfflineCopies();
					if (isCancelled()) return;
					const copy = copies.find((entry) => entry.jobId === id);
					if (copy === undefined) {
						setAvailability("missing");
						return;
					}
					setMediaFileId(copy.mediaFileId);
					setOwner(copy.owner);
					savedPositionRef.current = (await loadOfflinePosition(id)) ?? null;
					if (isCancelled()) return;
					setUri(offlineFileFor(id).uri);
					setAvailability("ready");
				} catch {
					if (!isCancelled()) setAvailability("missing");
				}
			})(),
		);
		return () => {
			cancelled.value = true;
		};
	}, [id]);

	return { availability, uri, mediaFileId, owner, savedPositionRef };
}

interface PlayerControlsProps {
	ended: boolean;
	paused: boolean;
	playLabel: string;
	clock: PlaybackClock;
	onBack: () => void;
	onTogglePlay: () => void;
	onSeekBy: (delta: number) => void;
}

function PlayerControls({ ended, paused, playLabel, clock, onBack, onTogglePlay, onSeekBy }: PlayerControlsProps): ReactNode {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	return (
		<>
			<Row gap="md" align="center" justify="flex-start" style={[styles.topBar, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
				<AppPressable style={styles.round} onPress={onBack} accessibilityRole="button" accessibilityLabel={t().offlineBack()}>
					<X size={iconSize.lg} color={colors.textPrimary} />
				</AppPressable>
				<AppText variant="label">{t().offlineBadge()}</AppText>
			</Row>
			<View style={styles.center} pointerEvents="box-none">
				<AppPressable
					style={styles.round}
					onPress={() => onSeekBy(-SEEK_STEP_SECONDS)}
					accessibilityRole="button"
					accessibilityLabel={t().playerSeekBack()}
				>
					<RotateCcw size={iconSize.lg} color={colors.textPrimary} />
				</AppPressable>
				<AppPressable style={styles.round} onPress={onTogglePlay} accessibilityRole="button" accessibilityLabel={playLabel}>
					<PlayStateIcon ended={ended} paused={paused} color={colors.textPrimary} />
				</AppPressable>
				<AppPressable
					style={styles.round}
					onPress={() => onSeekBy(SEEK_STEP_SECONDS)}
					accessibilityRole="button"
					accessibilityLabel={t().playerSeekForward()}
				>
					<RotateCw size={iconSize.lg} color={colors.textPrimary} />
				</AppPressable>
			</View>
			<View style={styles.bottomBar} pointerEvents="none">
				<ClockLabel clock={clock} />
			</View>
		</>
	);
}

function OfflinePlayerForJob({ jobId: id }: { jobId: string }) {
	const router = useRouter();
	const videoRef = useRef<EngineVideoRef | null>(null);
	const [clock] = useState(createPlaybackClock);
	const { availability, uri, mediaFileId, owner, savedPositionRef } = useOfflineSource(id);
	const [paused, setPaused] = useState(false);
	const [ended, setEnded] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [engineError, setEngineError] = useState<string | null>(null);
	const [engineRetryKey, setEngineRetryKey] = useState(0);
	const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pausedRef = useRef(false);
	const restoreAppliedRef = useRef(false);
	const lastPositionSaveRef = useRef(0);

	useEffect(() => {
		pausedRef.current = paused;
	}, [paused]);

	// Same keep-awake as the online player: the screen must not sleep out mid-film.
	useEffect(() => {
		detach(activateKeepAwakeSafely());
		return () => {
			detach(deactivateKeepAwakeSafely());
		};
	}, []);

	const clearHideTimer = useCallback(() => {
		if (hideTimerRef.current !== null) {
			clearTimeout(hideTimerRef.current);
			hideTimerRef.current = null;
		}
	}, []);

	const scheduleHide = useCallback(() => {
		clearHideTimer();
		hideTimerRef.current = setTimeout(() => {
			hideTimerRef.current = null;
			setControlsVisible(false);
		}, AUTO_HIDE_MS);
	}, [clearHideTimer]);

	const pokeControls = useCallback(() => {
		setControlsVisible(true);
		if (!pausedRef.current) scheduleHide();
	}, [scheduleHide]);

	// Controls stay while paused, ended or in error; they hide only during playback.
	useEffect(() => {
		if (paused || ended || engineError !== null || availability !== "ready") {
			clearHideTimer();
			return clearHideTimer;
		}
		scheduleHide();
		return clearHideTimer;
	}, [availability, clearHideTimer, ended, engineError, paused, scheduleHide]);

	// The latest offline position queues for upload; copies saved before the media
	// file id was recorded keep their position local only. Progress is queued under the
	// identity that saved the copy: after a server or profile switch the active identity
	// cannot own the media file, so the write waits for its owner instead of landing on
	// the wrong profile. Copies saved before the owner was recorded use the active identity.
	const queueProgress = useCallback(
		(position: number) => {
			if (mediaFileId === undefined || position <= 0) return;
			detach(queuePlaybackProgress({ mediaFileId, position }, owner));
		},
		[mediaFileId, owner],
	);

	const savePositionNow = useCallback(() => {
		if (!isSafeOfflineJobId(id)) return;
		// Before the first load the clock holds no position; saving its zero would
		// erase the position restored from storage if the engine fails to start.
		if (!restoreAppliedRef.current) return;
		const position = clock.getPosition();
		const duration = clock.getDuration();
		if (duration > 0 && position >= duration) return;
		detach(saveOfflinePosition(id, position));
		queueProgress(position);
	}, [clock, id, queueProgress]);

	useEffect(() => {
		const subscription = AppState.addEventListener("change", (next) => {
			if (next !== "active") {
				setPaused(true);
				savePositionNow();
			}
		});
		return () => subscription.remove();
	}, [savePositionNow]);

	// Leaving the player (button, hardware back, unmount) keeps the place; playback saves are throttled.
	useEffect(() => {
		return () => {
			clearHideTimer();
			savePositionNow();
		};
	}, [clearHideTimer, savePositionNow]);

	const savePositionThrottled = useCallback(
		(position: number) => {
			const now = Date.now();
			if (now - lastPositionSaveRef.current < POSITION_SAVE_INTERVAL_MS) return;
			lastPositionSaveRef.current = now;
			if (!isSafeOfflineJobId(id)) return;
			detach(saveOfflinePosition(id, position));
			queueProgress(position);
		},
		[id, queueProgress],
	);

	const handleLoad = useCallback(
		(durationSeconds: number) => {
			clock.setDuration(durationSeconds);
			if (restoreAppliedRef.current) return;
			restoreAppliedRef.current = true;
			const target = restoreOfflinePosition(savedPositionRef.current ?? undefined, durationSeconds);
			if (target > 0) {
				videoRef.current?.seek(target);
				clock.setPosition(target);
			}
		},
		[clock, savedPositionRef],
	);
	const handleProgress = useCallback(
		(positionSeconds: number, durationSeconds: number) => {
			clock.setPosition(positionSeconds);
			if (durationSeconds > 0) clock.setDuration(durationSeconds);
			savePositionThrottled(positionSeconds);
		},
		[clock, savePositionThrottled],
	);
	const handleEnd = useCallback(() => {
		setEnded(true);
		setPaused(true);
		setControlsVisible(true);
		clearHideTimer();
		if (isSafeOfflineJobId(id)) detach(clearOfflinePosition(id));
		const duration = clock.getDuration();
		if (duration > 0) queueProgress(duration);
	}, [clearHideTimer, clock, id, queueProgress]);
	const handleError = useCallback(() => setEngineError(t().offlinePlayerError()), []);

	// Remount the engine and resume where it failed: reloading seeks to the saved position on load.
	// Until the first load applies the restore, the clock has no position to capture,
	// so the stored one survives a retry after an engine failure at startup.
	const retryEngine = useCallback(() => {
		if (restoreAppliedRef.current) savedPositionRef.current = clock.getPosition();
		restoreAppliedRef.current = false;
		setEnded(false);
		setEngineError(null);
		setEngineRetryKey((key) => key + 1);
	}, [clock, savedPositionRef]);

	const replay = useCallback(() => {
		videoRef.current?.seek(0);
		clock.setPosition(0);
		setEnded(false);
		setPaused(false);
		pokeControls();
	}, [clock, pokeControls]);

	const togglePlay = useCallback(() => {
		if (ended) {
			replay();
			return;
		}
		pokeControls();
		if (!pausedRef.current) savePositionNow();
		setPaused(!pausedRef.current);
	}, [ended, pokeControls, replay, savePositionNow]);

	const seekBy = (delta: number): void => {
		const duration = clock.getDuration();
		// No duration yet means the engine has not loaded: seeking would move only the label.
		if (duration <= 0) return;
		const target = Math.min(Math.max(0, clock.getPosition() + delta), duration);
		videoRef.current?.seek(target);
		clock.setPosition(target);
		setEnded(false);
		pokeControls();
		savePositionNow();
	};

	const handleBackgroundPress = (): void => {
		if (controlsVisible) {
			setControlsVisible(false);
			clearHideTimer();
		} else {
			pokeControls();
		}
	};

	const goBack = (): void => {
		savePositionNow();
		backOr(router, "/downloads");
	};

	const renderMessage = (text: string): ReactNode => (
		<Stack gap="lg" align="center" justify="center" style={styles.message}>
			<AppText variant="heading">{text}</AppText>
			<AppButton label={t().offlineBack()} variant="tonal" onPress={goBack} />
		</Stack>
	);

	let playLabel = t().remotePause();
	if (ended) playLabel = t().playerReplay();
	else if (paused) playLabel = t().remotePlay();

	if (availability === "checking") return <View style={styles.root} />;
	if (availability === "missing" || uri === null) return <View style={styles.root}>{renderMessage(t().offlineMissing())}</View>;
	if (engineError !== null) {
		return (
			<View style={styles.root}>
				<Stack gap="lg" align="center" justify="center" style={styles.message}>
					<AppText variant="heading">{engineError}</AppText>
					<AppButton label={t().playerRetry()} variant="tonal" onPress={retryEngine} />
					<AppButton label={t().offlineBack()} variant="tonal" onPress={goBack} />
				</Stack>
			</View>
		);
	}

	return (
		<View style={styles.root}>
			<StatusBar hidden />
			<View style={styles.fill}>
				<VideoEngine
					key={engineRetryKey}
					uri={uri}
					headers={NO_HEADERS}
					paused={paused}
					videoRef={videoRef}
					onLoad={handleLoad}
					onProgress={handleProgress}
					onEnd={handleEnd}
					onError={handleError}
				/>
			</View>
			<AppPressable
				style={styles.fill}
				pressedScale={1}
				onPress={handleBackgroundPress}
				accessibilityRole="button"
				accessibilityLabel={t().playerToggleControls()}
			/>
			{controlsVisible ? (
				<PlayerControls
					ended={ended}
					paused={paused}
					playLabel={playLabel}
					clock={clock}
					onBack={goBack}
					onTogglePlay={togglePlay}
					onSeekBy={seekBy}
				/>
			) : null}
		</View>
	);
}
