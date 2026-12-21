import type { MediaChapter, MediaMarker, PlaybackSession, Subtitle } from "@reelvault/sdk/common";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { currentOutboxOwner, queuePlaybackProgress, queueWatched } from "@/common/api/outbox-runtime";
import { queryClient } from "@/common/api/queries/query-client";
import { reelvault, sessionController } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { preferencesQueryOptions } from "@/common/features/settings/hooks";
import { translateError } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import type { SubtitleCue } from "@/common/lib/srt";
import { safeUuid } from "@/common/lib/uuid";

import { classifyPlaybackFailure } from "./native-capabilities";
import { escalateCompatibility, getNativeCapabilities } from "./native-decoders";
import { invalidatePlaybackCachesAfterSave } from "./playback-invalidations";
import {
	initialPlaybackState,
	type PlaybackEvent,
	type PlaybackState,
	type PlaybackTransition,
	transitionPlayback,
} from "./playback-machine";
import {
	markWatchedWithOutbox,
	type PlaybackProgressBody,
	playbackProgressBody,
	resolveHeartbeatSubtitleId,
	savePlaybackProgressWithOutbox,
} from "./playback-progress";
import {
	audioStreamIndexFor,
	episodeDetailsQuery,
	loadPlaybackBackground,
	loadPlaybackEssentials,
	mediaStreamsQuery,
	type PlaybackBackgroundSource,
	type PlaybackEpisode,
	type PlaybackEssentials,
	type PlaybackEssentialsSource,
	type PlaybackMediaResource,
	type PlaybackNextEpisode,
	playbackProgressQuery,
	playbackTitleQuery,
	subtitleListQuery,
} from "./playback-resources";
import { pickHttpStatus, releasePlaybackSession, retryOnConflict } from "./player-logic";
import { createSeekCommandQueue } from "./seek-queue";
import { useSubtitleTrack } from "./use-subtitle-track";

const HEARTBEAT_INTERVAL_MS = 10_000;
const NO_SUBTITLE_OVERRIDE: string | null | undefined = undefined;
const NO_MARKERS: MediaMarker[] = [];
const NO_CHAPTERS: MediaChapter[] = [];
const NO_SUBTITLES: Subtitle[] = [];
// The server frees a session slot only after ffmpeg teardown finishes, so a
// create racing a fresh release (next-episode, quality change) can 409.
const CREATE_RETRY_DELAYS_MS = [300, 600, 900, 1200];

const playbackEssentialsSource: PlaybackEssentialsSource = {
	getMediaFile: (mediaFileId) => reelvault.media.get(mediaFileId, mediaStreamsQuery()),
	getPlaybackProgress: (metadataId) => reelvault.me.getPlaybackProgress(playbackProgressQuery(metadataId)),
	getResumeRewindSeconds: async () => {
		const profileId = sessionController.currentProfileId;
		let resumeRewindSeconds: number | undefined;
		if (profileId !== undefined) {
			const preferences = await queryClient.query(preferencesQueryOptions(profileId));
			resumeRewindSeconds = preferences.resumeRewindSeconds;
		}
		return resumeRewindSeconds;
	},
};

const playbackBackgroundSource: PlaybackBackgroundSource = {
	getTitleMetadata: (metadataId) => reelvault.metadata.get(metadataId, playbackTitleQuery()),
	getEpisode: (episodeId) => reelvault.episodes.get(episodeId, episodeDetailsQuery()),
	listMarkers: (mediaFileId) => reelvault.media.listMarkersForMediaFile(mediaFileId),
	listChapters: (mediaFileId) => reelvault.media.listChapters(mediaFileId),
	listSubtitles: (mediaFileId) => reelvault.subtitles.list(subtitleListQuery(mediaFileId)),
	getNeighbors: (episodeId) => reelvault.episodes.getNeighbors(episodeId),
	getPreferences: (mediaFileId) => reelvault.me.getMediaFilePreferences(mediaFileId),
};

function isConflict(error: unknown): boolean {
	return pickHttpStatus(error) === 409;
}

function dispatchPlayback(stateRef: { current: PlaybackState }, event: PlaybackEvent): PlaybackTransition {
	const transition = transitionPlayback(stateRef.current, event);
	stateRef.current = transition.state;
	return transition;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}

export interface PlaybackSessionController {
	mediaFile: PlaybackMediaResource | undefined;
	title: string | undefined;
	episode: PlaybackEpisode | undefined;
	markers: readonly MediaMarker[];
	chapters: MediaChapter[];
	subtitles: readonly Subtitle[];
	nextEpisode: PlaybackNextEpisode | null;
	session: PlaybackSession | undefined;
	playlistUrl: string | undefined;
	requestHeaders: Record<string, string>;
	cues: SubtitleCue[];
	/** The selected subtitle track's text could not be loaded; `cues` is empty, not "no subtitles". */
	subtitlesLoadFailed: boolean;
	retrySubtitles: () => void;
	subtitleDelayMs: number;
	subtitlesVisible: boolean;
	activeSubtitleId: string | null;
	seekTarget: number;
	/** Absolute (movie-time) offset of the HLS playlist's t=0 — changes on every server seek. */
	streamStartTime: number;
	error: string | undefined;
	reportPlayback: (positionSeconds: number, durationSeconds: number, paused: boolean) => void;
	flushProgress: () => void;
	completePlayback: () => Promise<void>;
	changeAudioStream: (streamIndex: number) => void;
	changeSubtitle: (subtitleId: string | null) => void;
	/** Server seek to absolute movie time; reloads the playlist unless the buffer already covers the target. */
	seekAbsolute: (targetSeconds: number) => Promise<{ reusedBuffer: boolean; localOffset: number }>;
	/**
	 * Called when the engine cannot decode a direct-stream session: recreates it with safer
	 * capabilities so the server transcodes. False when nothing safer is left (show the error).
	 */
	recoverFromDecodeFailure: (engineMessage: string) => boolean;
	/** Local offset the new playlist must start at after a reload — null when nothing is pending. */
	consumePendingSeekOnLoad: () => number | null;
	/** Reports the current position and pause state to the server right away instead of waiting for the heartbeat tick. */
	syncHeartbeat: () => void;
	/** Updates the pause state the next heartbeat reports without marking progress as reported. */
	setPlaybackPaused: (paused: boolean) => void;
}

/** The heartbeat reports the whole title length: the HLS duration shrinks after a server seek or resume offset. */
function reportedDuration(fullSeconds: number, engineSeconds: number): number | null {
	if (fullSeconds > 0) return fullSeconds;

	return engineSeconds > 0 ? engineSeconds : null;
}

function savePlaybackProgress(mediaFileId: string, body: PlaybackProgressBody): Promise<void> {
	return savePlaybackProgressWithOutbox(
		{
			updatePlaybackProgress: (id, progressBody) => reelvault.me.updatePlaybackProgress(id, progressBody),
			queuePlaybackProgress,
			currentOutboxOwner,
		},
		mediaFileId,
		body,
	);
}

function markWatched(mediaFileId: string): Promise<void> {
	return markWatchedWithOutbox(
		{
			bulkCreateWatchedHistory: (ids) => reelvault.me.bulkCreateWatchedHistory(ids),
			queueWatched,
			currentOutboxOwner,
		},
		mediaFileId,
	);
}

export function usePlaybackSession(mediaFileId: string): PlaybackSessionController {
	const ready = useSessionStore((state) => state.status === "ready");
	const [essentials, setEssentials] = useState<PlaybackEssentials | undefined>();
	const [title, setTitle] = useState<string | undefined>();
	const [episode, setEpisode] = useState<PlaybackEpisode | undefined>();
	const [markers, setMarkers] = useState<MediaMarker[]>(NO_MARKERS);
	const [chapters, setChapters] = useState<MediaChapter[]>(NO_CHAPTERS);
	const [subtitles, setSubtitles] = useState<Subtitle[]>(NO_SUBTITLES);
	const [nextEpisode, setNextEpisode] = useState<PlaybackNextEpisode | null>(null);
	const [subtitleDelayMs, setSubtitleDelayMs] = useState(0);
	const [session, setSession] = useState<PlaybackSession | undefined>();
	const [startedFileId, setStartedFileId] = useState<string | undefined>();
	const [error, setError] = useState<string | undefined>();
	const [audioStreamIndex, setAudioStreamIndex] = useState<number | undefined>();
	const [subtitleOverride, setSubtitleOverride] = useState<string | null | undefined>();
	const [seekTarget, setSeekTarget] = useState(0);
	const [streamStartTime, setStreamStartTime] = useState(0);
	const [playlistRevision, setPlaylistRevision] = useState(0);
	// Server seeks run one after another so a second seek issued mid-flight is applied, not dropped.
	const [seekCommandQueue] = useState(createSeekCommandQueue);
	const positionRef = useRef(0);
	const hasReportedProgressRef = useRef(false);
	const durationRef = useRef(0);
	const pausedRef = useRef(false);
	const audioIndexRef = useRef<number | null>(null);
	const subtitleOverrideRef = useRef<string | null | undefined>(NO_SUBTITLE_OVERRIDE);
	const sessionIdRef = useRef<string | null>(null);
	const playbackStateRef = useRef<PlaybackState>(initialPlaybackState);
	const unmountingRef = useRef(false);
	const streamStartRef = useRef(0);
	const pendingSeekRef = useRef<number | null>(null);
	const fullDurationRef = useRef(0);
	const createdOnceRef = useRef(false);
	const sessionModeRef = useRef<PlaybackSession["mode"] | null>(null);

	// The native HLS engine bypasses session-fetch; the playlist URL is SDK-derived from the
	// validated server origin, which the store refuses when it is non-local cleartext HTTP.
	const livePlaylistUrl = session
		? `${reelvault.playbackSessions.getPlaylistUrl(session.sessionId)}?revision=${playlistRevision}`
		: undefined;
	const mediaFile = essentials?.mediaFile;

	useEffect(() => {
		audioIndexRef.current = audioStreamIndex ?? null;
	}, [audioStreamIndex]);

	useEffect(() => {
		subtitleOverrideRef.current = subtitleOverride;
	}, [subtitleOverride]);

	useEffect(() => {
		const flags = { cancelled: false };
		hasReportedProgressRef.current = false;
		positionRef.current = 0;
		const loadEssentials = async (): Promise<void> => {
			try {
				setTitle(undefined);
				const loaded = await loadPlaybackEssentials(playbackEssentialsSource, mediaFileId);
				if (flags.cancelled) return;
				setEssentials(loaded);
				dispatchPlayback(playbackStateRef, { type: "VIEW_LOADED" });
				if (loaded.resumePositionSeconds > 0) setSeekTarget(loaded.resumePositionSeconds);
				const audioIndex = audioStreamIndexFor(loaded.progress);
				if (audioIndex !== undefined) setAudioStreamIndex(audioIndex);
			} catch (loadError: unknown) {
				if (!flags.cancelled) {
					dispatchPlayback(playbackStateRef, { type: "VIEW_FAILED" });
					setError(translateError(loadError, t().playerStartFailed()));
				}
			}
		};
		detach(loadEssentials());
		return () => {
			flags.cancelled = true;
		};
	}, [mediaFileId]);

	const subtitlesEnabledForCreate = subtitleOverride === undefined ? null : subtitleOverride !== null;

	// Runs before the session effect cleanup below so it can tell an unmount apart from a dependency-driven session swap.
	useEffect(() => {
		unmountingRef.current = false;
		return () => {
			unmountingRef.current = true;
		};
	}, []);

	useEffect(() => {
		if (essentials === undefined) return noop;
		const flags = { cancelled: false };
		if (createdOnceRef.current) {
			if (positionRef.current > 1) pendingSeekRef.current = positionRef.current;
			streamStartRef.current = 0;
			setStreamStartTime(0);
			setSeekTarget(0);
		}
		const release = (sessionId: string): void => {
			detach(releasePlaybackSession(() => reelvault.playbackSessions.release(sessionId)));
		};
		const releaseLiveSession = (): void => {
			const sessionId = sessionIdRef.current;
			sessionIdRef.current = null;
			if (sessionId !== null) release(sessionId);
		};
		const playbackEnded = (): boolean => playbackStateRef.current.phase === "ended";
		const isUnmounting = (): boolean => unmountingRef.current;
		const createWithRetry = (): Promise<PlaybackSession | undefined> =>
			retryOnConflict({
				attempt: async () =>
					reelvault.playbackSessions.create(
						{
							mediaFileId,
							...(await getNativeCapabilities(mediaFileId)),
							audioStreamIndex: audioStreamIndex ?? null,
							subtitlesEnabled: subtitlesEnabledForCreate,
						},
						{ idempotencyKey: safeUuid() },
					),
				isConflict,
				isCancelled: () => flags.cancelled,
				delaysMs: CREATE_RETRY_DELAYS_MS,
				wait: sleep,
			});
		const startSession = async (): Promise<void> => {
			try {
				const created = await createWithRetry();
				if (created === undefined) return;
				if (flags.cancelled) {
					release(created.sessionId);
					return;
				}
				createdOnceRef.current = true;
				sessionIdRef.current = created.sessionId;
				sessionModeRef.current = created.mode;
				dispatchPlayback(playbackStateRef, { type: "SESSION_CREATED" });
				setSession(created);
				setStartedFileId(mediaFileId);
			} catch (createError: unknown) {
				if (!flags.cancelled) {
					dispatchPlayback(playbackStateRef, { type: "SESSION_CREATE_FAILED" });
					setError(translateError(createError, t().playerStartFailed()));
				}
			}
		};
		detach(startSession());
		return () => {
			flags.cancelled = true;
			setSession(undefined);
			if (!playbackEnded()) {
				const body = playbackProgressBody({
					position: positionRef.current,
					hasReportedProgress: hasReportedProgressRef.current,
					audioStreamIndex: audioIndexRef.current,
					subtitleId: subtitleOverrideRef.current,
				});
				if (body !== undefined) {
					const saved = savePlaybackProgress(mediaFileId, body);
					detach(isUnmounting() ? invalidatePlaybackCachesAfterSave(queryClient, essentials.mediaFile.metadataId, saved) : saved);
				}
			}
			if (isUnmounting()) {
				const { commands } = dispatchPlayback(playbackStateRef, { type: "TEARDOWN" });
				for (const command of commands) {
					if (command.type === "release") releaseLiveSession();
				}
			}
			// Terminal phases ignore TEARDOWN; their last session id must still be released.
			releaseLiveSession();
		};
	}, [essentials, mediaFileId, audioStreamIndex, subtitlesEnabledForCreate]);

	useEffect(() => {
		if (mediaFile === undefined || startedFileId !== mediaFileId) return noop;
		const flags = { cancelled: false };
		detach(
			loadPlaybackBackground(
				playbackBackgroundSource,
				// Only the TV player renders the episode label and the title; the phone player never reads either.
				{ mediaFile, isCancelled: () => flags.cancelled, includeEpisode: isTvBuild, includeTitle: isTvBuild },
				{
					title: setTitle,
					episode: setEpisode,
					markers: setMarkers,
					chapters: setChapters,
					subtitles: setSubtitles,
					nextEpisode: setNextEpisode,
					subtitleDelayMs: setSubtitleDelayMs,
				},
			),
		);
		return () => {
			flags.cancelled = true;
		};
	}, [mediaFile, mediaFileId, startedFileId]);

	const subtitleTrack = useSubtitleTrack({
		ready,
		subtitles,
		subtitleOverride,
		sessionSubtitleId: session?.subtitleId,
		subtitlesEnabled: session?.subtitlesEnabled,
	});

	const syncHeartbeat = useCallback((): void => {
		const current = session;
		if (current === undefined || playbackStateRef.current.phase === "ended") return;
		const currentSessionId = current.sessionId;
		detach(
			(async (): Promise<void> => {
				try {
					await reelvault.playbackSessions.keepAlive(currentSessionId, {
						position: positionRef.current,
						duration: reportedDuration(fullDurationRef.current, durationRef.current),
						isPaused: pausedRef.current,
						subtitleId: resolveHeartbeatSubtitleId(subtitleOverrideRef.current, current.subtitleId),
					});
				} catch (keepAliveError: unknown) {
					if (pickHttpStatus(keepAliveError) === 404 && sessionIdRef.current === currentSessionId) {
						// The machine owns the revival cap; the essentials reference is what re-runs the session effect.
						const { state: next } = dispatchPlayback(playbackStateRef, { type: "SESSION_LOST" });
						if (next.phase === "failed") {
							setError(t().playerStartFailed());
						} else if (next.phase === "recovering") {
							setEssentials((latest) => (latest === undefined ? latest : { ...latest }));
						}
					}
				}
			})(),
		);
	}, [session]);

	const setPlaybackPaused = useCallback((paused: boolean): void => {
		pausedRef.current = paused;
		dispatchPlayback(playbackStateRef, { type: "SET_PAUSED", paused });
	}, []);

	useEffect(() => {
		if (session === undefined) return noop;
		const timer = setInterval(() => {
			syncHeartbeat();
		}, session.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS);
		return () => {
			clearInterval(timer);
		};
	}, [session, syncHeartbeat]);

	const flushProgress = useCallback((): void => {
		if (playbackStateRef.current.phase === "ended") return;
		const body = playbackProgressBody({
			position: positionRef.current,
			hasReportedProgress: hasReportedProgressRef.current,
			audioStreamIndex: audioIndexRef.current,
			subtitleId: subtitleOverrideRef.current,
		});
		if (body === undefined) return;
		detach(savePlaybackProgress(mediaFileId, body));
	}, [mediaFileId]);

	const fullDuration = mediaFile?.duration ?? 0;
	useEffect(() => {
		fullDurationRef.current = fullDuration;
	}, [fullDuration]);
	const completePlayback = useCallback((): Promise<void> => {
		dispatchPlayback(playbackStateRef, { type: "ENDED" });
		return markWatched(mediaFileId);
	}, [mediaFileId]);

	const changeAudioStream = useCallback((streamIndex: number): void => {
		if (audioIndexRef.current === streamIndex) return;
		audioIndexRef.current = streamIndex;
		setAudioStreamIndex(streamIndex);
	}, []);

	const changeSubtitle = useCallback(
		(subtitleId: string | null): void => {
			setSubtitleOverride(subtitleId);
			subtitleOverrideRef.current = subtitleId;
			const body = playbackProgressBody({
				position: positionRef.current,
				hasReportedProgress: hasReportedProgressRef.current,
				audioStreamIndex: audioIndexRef.current,
				subtitleId,
			});
			if (body === undefined) return;
			detach(savePlaybackProgress(mediaFileId, body));
		},
		[mediaFileId],
	);

	const seekAbsolute = useCallback(
		(targetSeconds: number): Promise<{ reusedBuffer: boolean; localOffset: number }> =>
			seekCommandQueue.enqueueSeek(targetSeconds, async (target) => {
				const sessionId = sessionIdRef.current;
				if (sessionId === null) return { reusedBuffer: true, localOffset: Math.max(0, target - streamStartRef.current) };
				const response = await reelvault.playbackSessions.seek(sessionId, target);
				streamStartRef.current = response.startTime;
				setStreamStartTime(response.startTime);
				if (response.reusedBuffer) {
					const localOffset = Math.max(0, response.position - response.startTime);
					positionRef.current = target;
					hasReportedProgressRef.current = true;
					return { reusedBuffer: true, localOffset };
				}
				pendingSeekRef.current = response.position;
				positionRef.current = response.position;
				hasReportedProgressRef.current = true;
				setPlaylistRevision((revision) => revision + 1);
				return { reusedBuffer: false, localOffset: Math.max(0, response.position - response.startTime) };
			}),
		[seekCommandQueue],
	);

	const recoverFromDecodeFailure = useCallback(
		(engineMessage: string): boolean => {
			const current = playbackStateRef.current;
			// The failing engine can report several errors before the replacement session mounts; they are one failure.
			if (current.phase === "recovering" && current.reason === "decode-failure") return true;
			// A transcode already outputs the safest format; failing there is not a capability problem.
			const canRecover =
				current.phase === "ready" &&
				!current.decodeRecoveryAttempted &&
				sessionModeRef.current === "direct-stream" &&
				escalateCompatibility(mediaFileId, classifyPlaybackFailure(engineMessage));
			const { commands } = dispatchPlayback(playbackStateRef, { type: "DECODE_FAILED", canRecover });
			if (!commands.some((command) => command.type === "retryDecode")) return false;
			setEssentials((latest) => (latest === undefined ? latest : { ...latest }));

			return true;
		},
		[mediaFileId],
	);

	const consumePendingSeekOnLoad = useCallback((): number | null => {
		const pending = pendingSeekRef.current;
		if (pending === null) return null;
		pendingSeekRef.current = null;
		return Math.max(0, pending - streamStartRef.current);
	}, []);

	const reportPlayback = useCallback(
		(positionSeconds: number, durationSeconds: number, paused: boolean): void => {
			positionRef.current = positionSeconds;
			hasReportedProgressRef.current = true;
			if (durationSeconds > 0) durationRef.current = durationSeconds;
			setPlaybackPaused(paused);
		},
		[setPlaybackPaused],
	);

	const cookieHeader = useSyncExternalStore(sessionController.subscribe, () => sessionController.getCookieHeader());
	const requestHeaders = useMemo<Record<string, string>>(() => {
		const headers: Record<string, string> = {};
		if (cookieHeader !== undefined) headers.Cookie = cookieHeader;
		return headers;
	}, [cookieHeader]);

	return {
		mediaFile,
		title,
		episode,
		markers,
		chapters,
		subtitles,
		nextEpisode,
		session,
		playlistUrl: livePlaylistUrl,
		requestHeaders,
		cues: subtitleTrack.cues,
		subtitlesLoadFailed: subtitleTrack.subtitlesLoadFailed,
		retrySubtitles: subtitleTrack.retrySubtitles,
		subtitleDelayMs,
		subtitlesVisible: subtitleTrack.subtitlesVisible,
		activeSubtitleId: subtitleTrack.activeSubtitleId,
		seekTarget,
		streamStartTime,
		error,
		reportPlayback,
		flushProgress,
		completePlayback,
		changeAudioStream,
		changeSubtitle,
		seekAbsolute,
		recoverFromDecodeFailure,
		consumePendingSeekOnLoad,
		syncHeartbeat,
		setPlaybackPaused,
	};
}
