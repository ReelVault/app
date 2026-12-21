import { useQueryClient } from "@tanstack/react-query";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { createPlaybackClock, usePlaybackDuration } from "@/common/features/player/playback-clock";
import { finishPlayback } from "@/common/features/player/playback-invalidations";
import { clampSeekTarget, shownDurationFor, takeAutoSkipMarker } from "@/common/features/player/player-logic";
import { usePlaybackSession } from "@/common/features/player/use-playback-session";
import type { EngineVideoRef } from "@/common/features/player/video-engine-types";
import { useProfilePreferences } from "@/common/features/settings/hooks";
import { t } from "@/common/i18n/messages";
import { backOr } from "@/common/lib/back-or";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { showToast } from "@/common/lib/toast-store";

import { drainSeekQueue, type SeekQueueState } from "./seek-queue";

interface AutoSkipPreferences {
	intro: boolean;
	credits: boolean;
	recap: boolean;
}

export async function activateKeepAwakeSafely(): Promise<void> {
	try {
		await activateKeepAwakeAsync();
	} catch {
		noop();
	}
}

export async function deactivateKeepAwakeSafely(): Promise<void> {
	try {
		await deactivateKeepAwake();
	} catch {
		noop();
	}
}

/**
 * The player plumbing the phone and TV screens share verbatim: the playback
 * session, clock, paused/ended flags, keep-awake, marker auto-skip refs, the
 * media load/progress handlers and the resume-on-load seek. Each screen keeps
 * its own controls, focus and rendering.
 */
export function usePlayerScreen(fileId: string) {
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
	const [engineBuffering, setEngineBuffering] = useState(true);
	const pausedRef = useRef(false);
	const resumeAppliedRef = useRef(false);
	const skippedMarkersRef = useRef<Set<string>>(new Set());
	const autoSkipRef = useRef<AutoSkipPreferences>({ intro: false, credits: false, recap: false });
	const seekStateRef = useRef<SeekQueueState>({ inFlight: false, pending: null });

	const {
		reportPlayback,
		flushProgress,
		completePlayback,
		consumePendingSeekOnLoad,
		seekAbsolute,
		setPlaybackPaused,
		syncHeartbeat,
		streamStartTime,
		subtitleDelayMs,
	} = playback;
	const markers = playback.markers;
	const chapters = playback.chapters;
	const nextEpisode = playback.nextEpisode;
	const autoplayNext = Boolean(preferences.data?.autoplay);
	const shownDuration = shownDurationFor(playback.mediaFile?.duration, engineDuration);
	const hasSession = playback.session !== undefined;

	useEffect(() => {
		detach(activateKeepAwakeSafely());
		return () => {
			detach(deactivateKeepAwakeSafely());
		};
	}, []);

	// The selected subtitle track failed to load: say so once per track instead of showing nothing.
	const subtitleFailureToastRef = useRef<string | null>(null);
	useEffect(() => {
		if (!playback.subtitlesLoadFailed) {
			subtitleFailureToastRef.current = null;
			return;
		}
		const failedId = playback.activeSubtitleId;
		if (failedId !== null && subtitleFailureToastRef.current !== failedId) {
			subtitleFailureToastRef.current = failedId;
			showToast(t().errorGeneric(), "error");
		}
	}, [playback.subtitlesLoadFailed, playback.activeSubtitleId]);

	useEffect(() => {
		pausedRef.current = paused;
		if (!hasSession) return;
		setPlaybackPaused(paused);
		syncHeartbeat();
	}, [paused, hasSession, setPlaybackPaused, syncHeartbeat]);

	useEffect(() => {
		const subscription = AppState.addEventListener("change", (next) => {
			if (next !== "active") {
				setPaused(true);
				flushProgress();
			}
		});
		return () => subscription.remove();
	}, [flushProgress]);

	useEffect(() => {
		autoSkipRef.current = {
			intro: preferences.data?.autoSkipIntro ?? false,
			credits: preferences.data?.autoSkipCredits ?? false,
			recap: preferences.data?.autoSkipRecap ?? false,
		};
	}, [preferences.data]);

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
							showToast(t().errorGeneric(), "error");
						}
					})(),
				);
			}
		},
		[clock, markers, reportPlayback, seekAbsolute, streamStartTime],
	);

	const handleBufferingChange = useCallback((buffering: boolean) => {
		setEngineBuffering(buffering);
	}, []);

	const { recoverFromDecodeFailure } = playback;
	const handleEngineError = useCallback(
		(message: string) => {
			if (recoverFromDecodeFailure(message)) return;
			setEngineError(t().playerStartFailed());
		},
		[recoverFromDecodeFailure],
	);

	const readCurrentSeconds = useCallback((): number => streamStartTime + clock.getPosition(), [clock, streamStartTime]);

	const applySeek = useCallback(
		(targetSeconds: number) => {
			const state = seekStateRef.current;
			state.pending = clampSeekTarget(targetSeconds, shownDuration);
			if (state.inFlight) return;
			detach(
				drainSeekQueue(state, async (target) => {
					try {
						const result = await seekAbsolute(target);
						if (result.reusedBuffer) {
							videoRef.current?.seek(result.localOffset);
						}
						clock.setPosition(result.localOffset);
						syncHeartbeat();
					} catch {
						showToast(t().errorGeneric(), "error");
					}
				}),
			);
		},
		[clock, seekAbsolute, shownDuration, syncHeartbeat, videoRef],
	);

	useEffect(() => {
		if (resumeAppliedRef.current || engineDuration <= 0 || playback.seekTarget <= 0) return;
		resumeAppliedRef.current = true;
		videoRef.current?.seek(playback.seekTarget);
		clock.setPosition(playback.seekTarget);
	}, [clock, engineDuration, playback.seekTarget]);

	const finishAndClose = useCallback(() => {
		detach(
			finishPlayback({
				client: queryClient,
				metadataId: playback.mediaFile?.metadataId,
				completePlayback,
				close: () => backOr(router, "/(main)/home"),
			}),
		);
	}, [completePlayback, playback.mediaFile?.metadataId, queryClient, router]);

	return {
		router,
		playback,
		preferences,
		videoRef,
		clock,
		engineDuration,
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
		seekAbsolute,
		streamStartTime,
		subtitleDelayMs,
		pausedRef,
		skippedMarkersRef,
		handleLoad,
		handleProgress,
		handleEngineError,
		readCurrentSeconds,
		applySeek,
		finishAndClose,
	};
}
