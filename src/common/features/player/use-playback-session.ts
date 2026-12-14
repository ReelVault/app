import type { PlaybackSession, PlaybackViewResponse } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isTransientMutationError, type PlaybackProgressOperationPayload } from "@/common/api/mutation-outbox";
import { currentOutboxOwner, queuePlaybackProgress } from "@/common/api/outbox-runtime";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault, sessionController } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { translateError } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { parseSubtitleTrack, type SubtitleCue } from "@/common/lib/srt";
import { safeUuid } from "@/common/lib/uuid";
import { classifyPlaybackFailure } from "./native-capabilities";
import { escalateCompatibility, getNativeCapabilities } from "./native-decoders";
import {
	initialPlaybackState,
	type PlaybackEvent,
	type PlaybackState,
	type PlaybackTransition,
	transitionPlayback,
} from "./playback-machine";
import { pickHttpStatus, releasePlaybackSession, subtitleContentId } from "./player-logic";
import { createSeekCommandQueue } from "./seek-queue";

const HEARTBEAT_INTERVAL_MS = 10_000;
// Resume inside the closing seconds restarts from zero — same rule as the web player.
const RESUME_TAIL_SECONDS = 5;
const WATCHED_FALLBACK_POSITION = Number.MAX_SAFE_INTEGER;
// The server frees a session slot only after ffmpeg teardown finishes, so a
// create racing a fresh release (next-episode, quality change) can 409.
const CREATE_RETRY_DELAYS_MS = [300, 600, 900, 1200];
const NO_CUES: SubtitleCue[] = [];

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
	view: PlaybackViewResponse | undefined;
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
	completePlayback: () => void;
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
}

type PlaybackProgressBody = Parameters<typeof reelvault.me.updatePlaybackProgress>[1];

/** The heartbeat reports the whole title length: the HLS duration shrinks after a server seek or resume offset. */
function reportedDuration(fullSeconds: number, engineSeconds: number): number | null {
	if (fullSeconds > 0) return fullSeconds;

	return engineSeconds > 0 ? engineSeconds : null;
}

async function savePlaybackProgress(mediaFileId: string, body: PlaybackProgressBody): Promise<void> {
	// Snapshot the owner before the attempt, like useAppMutation: a switch while the
	// request is in flight must not queue this profile's progress under the new one.
	const owner = currentOutboxOwner();
	try {
		await reelvault.me.updatePlaybackProgress(mediaFileId, body);
	} catch (error: unknown) {
		// A transient failure queues the furthest position for replay on reconnect; a
		// definitive refusal is dropped, matching the best-effort saves during playback.
		if (isTransientMutationError(error) && typeof body.position === "number") {
			const payload: PlaybackProgressOperationPayload = { mediaFileId, position: body.position };
			if (body.audioStreamIndex !== undefined && body.audioStreamIndex !== null) payload.audioStreamIndex = body.audioStreamIndex;
			if (body.subtitleId !== undefined) payload.subtitleId = body.subtitleId;
			try {
				await queuePlaybackProgress(payload, owner);
			} catch {
				noop();
			}
		}
	}
}

export function usePlaybackSession(mediaFileId: string): PlaybackSessionController {
	const ready = useSessionStore((state) => state.status === "ready");
	const [view, setView] = useState<PlaybackViewResponse | undefined>();
	const [session, setSession] = useState<PlaybackSession | undefined>();
	const [error, setError] = useState<string | undefined>();
	const [audioStreamIndex, setAudioStreamIndex] = useState<number | undefined>();
	const [subtitleOverride, setSubtitleOverride] = useState<string | null | undefined>();
	const [seekTarget, setSeekTarget] = useState(0);
	const [streamStartTime, setStreamStartTime] = useState(0);
	const [playlistRevision, setPlaylistRevision] = useState(0);
	// Server seeks run one after another so a second seek issued mid-flight is applied, not dropped.
	const [seekCommandQueue] = useState(createSeekCommandQueue);
	const positionRef = useRef(0);
	const durationRef = useRef(0);
	const pausedRef = useRef(false);
	const audioIndexRef = useRef<number | null>(null);
	const subtitleOverrideRef = useRef<{ value: string | null | undefined }>({ value: undefined });
	const sessionIdRef = useRef<string | null>(null);
	const playbackStateRef = useRef<PlaybackState>(initialPlaybackState);
	const unmountingRef = useRef(false);
	const streamStartRef = useRef(0);
	const pendingSeekRef = useRef<number | null>(null);
	const fullDurationRef = useRef(0);
	const createdOnceRef = useRef(false);
	const sessionModeRef = useRef<PlaybackSession["mode"] | null>(null);

	const livePlaylistUrl = session
		? `${reelvault.playbackSessions.getPlaylistUrl(session.sessionId)}?revision=${playlistRevision}`
		: undefined;

	useEffect(() => {
		audioIndexRef.current = audioStreamIndex ?? null;
	}, [audioStreamIndex]);

	useEffect(() => {
		subtitleOverrideRef.current.value = subtitleOverride;
	}, [subtitleOverride]);

	useEffect(() => {
		const flags = { cancelled: false };
		const loadView = async (): Promise<void> => {
			try {
				// Only the sections the player reads; the view omits the rest (core: mediaFile, metadata, effectivePreferences).
				const viewData = await reelvault.playbackSessions.getView(mediaFileId, {
					include: ["episode", "markers", "subtitles", "progress", "nextEpisode", "chapters", "subtitleDelayMs"],
				});
				if (flags.cancelled) return;
				setView(viewData);
				dispatchPlayback(playbackStateRef, { type: "VIEW_LOADED" });
				const progress = viewData.progress;
				if (
					progress !== null &&
					progress !== undefined &&
					!progress.completed &&
					progress.position > 1 &&
					progress.duration > progress.position + RESUME_TAIL_SECONDS
				) {
					setSeekTarget(progress.position);
				}
				if (typeof progress?.audioStreamIndex === "number") setAudioStreamIndex(progress.audioStreamIndex);
			} catch (viewError: unknown) {
				if (!flags.cancelled) {
					dispatchPlayback(playbackStateRef, { type: "VIEW_FAILED" });
					setError(translateError(viewError, t().playerStartFailed()));
				}
			}
		};
		detach(loadView());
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
		if (view === undefined) return noop;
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
		const createWithRetry = async (): Promise<PlaybackSession> => {
			let lastError: unknown = null;
			for (let attempt = 0; attempt <= CREATE_RETRY_DELAYS_MS.length; attempt += 1) {
				try {
					return await reelvault.playbackSessions.create(
						{
							mediaFileId,
							...(await getNativeCapabilities(mediaFileId)),
							audioStreamIndex: audioStreamIndex ?? null,
							subtitlesEnabled: subtitlesEnabledForCreate,
						},
						{ idempotencyKey: safeUuid() },
					);
				} catch (createError: unknown) {
					lastError = createError;
					if (!isConflict(createError) || attempt === CREATE_RETRY_DELAYS_MS.length) throw createError;
					await sleep(CREATE_RETRY_DELAYS_MS[attempt]);
				}
			}
			throw lastError;
		};
		const startSession = async (): Promise<void> => {
			try {
				const created = await createWithRetry();
				if (flags.cancelled) {
					release(created.sessionId);
					return;
				}
				createdOnceRef.current = true;
				sessionIdRef.current = created.sessionId;
				sessionModeRef.current = created.mode;
				dispatchPlayback(playbackStateRef, { type: "SESSION_CREATED" });
				setSession(created);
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
				detach(savePlaybackProgress(mediaFileId, { position: positionRef.current }));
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
	}, [view, mediaFileId, audioStreamIndex, subtitlesEnabledForCreate]);

	const activeSubtitleId = subtitleOverride !== undefined ? subtitleOverride : (session?.subtitleId ?? null);
	const contentSubtitleId = subtitleContentId(view?.subtitles, activeSubtitleId);
	const subtitlesQuery = useQuery({
		queryKey: queryKeys.subtitleContent(contentSubtitleId ?? ""),
		queryFn: () => reelvault.subtitles.getContent(contentSubtitleId ?? ""),
		enabled: ready && contentSubtitleId !== undefined,
	});
	const cues = useMemo(() => parseSubtitleTrack(subtitlesQuery.data ?? ""), [subtitlesQuery.data]);
	const { refetch: refetchSubtitles } = subtitlesQuery;
	const retrySubtitles = useCallback((): void => {
		detach(refetchSubtitles());
	}, [refetchSubtitles]);

	useEffect(() => {
		const current = session;
		if (!current) return noop;
		const beat = async (): Promise<void> => {
			try {
				await reelvault.playbackSessions.keepAlive(current.sessionId, {
					position: positionRef.current,
					duration: reportedDuration(fullDurationRef.current, durationRef.current),
					isPaused: pausedRef.current,
					subtitleId: subtitleOverrideRef.current.value ?? current.subtitleId,
				});
			} catch (keepAliveError: unknown) {
				if (pickHttpStatus(keepAliveError) === 404 && sessionIdRef.current === current.sessionId) {
					// The machine owns the revival cap; setView stays the executor: it is what re-runs the session effect.
					const { state: next } = dispatchPlayback(playbackStateRef, {
						type: "SESSION_LOST",
						positionSeconds: positionRef.current,
					});
					if (next.phase === "failed") {
						setError(t().playerStartFailed());
					} else if (next.phase === "recovering") {
						setView((latest) => (latest === undefined ? latest : { ...latest }));
					}
				}
			}
		};
		const timer = setInterval(() => {
			if (playbackStateRef.current.phase === "ended") return;
			detach(beat());
		}, current.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS);
		return () => {
			clearInterval(timer);
		};
	}, [session]);

	const flushProgress = useCallback((): void => {
		if (playbackStateRef.current.phase === "ended") return;
		const body: { position: number; audioStreamIndex?: number; subtitleId?: string | null } = { position: positionRef.current };
		const audio = audioIndexRef.current;
		if (audio !== null) body.audioStreamIndex = audio;
		const subtitle = subtitleOverrideRef.current.value;
		if (subtitle !== undefined) body.subtitleId = subtitle;
		detach(savePlaybackProgress(mediaFileId, body));
	}, [mediaFileId]);

	const fullDuration = view?.mediaFile.duration ?? 0;
	useEffect(() => {
		fullDurationRef.current = fullDuration;
	}, [fullDuration]);
	const completePlayback = useCallback((): void => {
		dispatchPlayback(playbackStateRef, { type: "ENDED" });
		const duration = fullDuration > 0 ? fullDuration : durationRef.current;
		const finalPosition = duration > 0 ? duration : WATCHED_FALLBACK_POSITION;
		detach(savePlaybackProgress(mediaFileId, { position: finalPosition }));
	}, [fullDuration, mediaFileId]);

	const changeAudioStream = useCallback((streamIndex: number): void => {
		if (audioIndexRef.current === streamIndex) return;
		setAudioStreamIndex(streamIndex);
	}, []);

	const changeSubtitle = useCallback(
		(subtitleId: string | null): void => {
			setSubtitleOverride(subtitleId);
			subtitleOverrideRef.current.value = subtitleId;
			const body: { position: number; subtitleId: string | null; audioStreamIndex?: number } = {
				position: positionRef.current,
				subtitleId,
			};
			const audio = audioIndexRef.current;
			if (audio !== null) body.audioStreamIndex = audio;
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
					return { reusedBuffer: true, localOffset };
				}
				pendingSeekRef.current = response.position;
				positionRef.current = response.position;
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
			const { commands } = dispatchPlayback(playbackStateRef, {
				type: "DECODE_FAILED",
				canRecover,
				positionSeconds: positionRef.current,
			});
			if (!commands.some((command) => command.type === "retryDecode")) return false;
			setView((latest) => (latest === undefined ? latest : { ...latest }));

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

	const reportPlayback = useCallback((positionSeconds: number, durationSeconds: number, paused: boolean): void => {
		positionRef.current = positionSeconds;
		if (durationSeconds > 0) durationRef.current = durationSeconds;
		pausedRef.current = paused;
		dispatchPlayback(playbackStateRef, { type: "SET_PAUSED", paused });
	}, []);

	const cookieHeader = useSyncExternalStore(sessionController.subscribe, () => sessionController.getCookieHeader());
	const requestHeaders = useMemo<Record<string, string>>(() => {
		const headers: Record<string, string> = {};
		if (cookieHeader !== undefined) headers.Cookie = cookieHeader;
		return headers;
	}, [cookieHeader]);
	const subtitlesVisible = subtitleOverride !== undefined ? subtitleOverride !== null : session?.subtitlesEnabled === true;
	const subtitlesLoadFailed = subtitlesVisible && contentSubtitleId !== undefined && subtitlesQuery.isError;
	const subtitleDelayMs = view?.subtitleDelayMs ?? 0;

	return {
		view,
		session,
		playlistUrl: livePlaylistUrl,
		requestHeaders,
		cues: subtitlesVisible ? cues : NO_CUES,
		subtitlesLoadFailed,
		retrySubtitles,
		subtitleDelayMs,
		subtitlesVisible,
		activeSubtitleId,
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
	};
}
