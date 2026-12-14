import type { PlaybackSession, PlaybackViewResponse } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isTransientMutationError, type PlaybackProgressOperationPayload } from "@/common/api/mutation-outbox";
import { queuePlaybackProgress } from "@/common/api/outbox-runtime";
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
import { type PlaybackState, transitionPlayback } from "./playback-machine";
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
				await queuePlaybackProgress(payload);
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
	const endedRef = useRef(false);
	const streamStartRef = useRef(0);
	const pendingSeekRef = useRef<number | null>(null);
	const fullDurationRef = useRef(0);
	const createdOnceRef = useRef(false);
	const revivalsRef = useRef(0);
	const sessionModeRef = useRef<PlaybackSession["mode"] | null>(null);
	// The failing engine can report several errors before the replacement session mounts; they are one failure.
	const recoveringRef = useRef(false);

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
				recoveringRef.current = false;
				setSession(created);
			} catch (createError: unknown) {
				if (!flags.cancelled) {
					setError(translateError(createError, t().playerStartFailed()));
				}
			}
		};
		detach(startSession());
		return () => {
			flags.cancelled = true;
			const currentSessionId = sessionIdRef.current;
			sessionIdRef.current = null;
			setSession(undefined);
			if (!endedRef.current) {
				detach(savePlaybackProgress(mediaFileId, { position: positionRef.current }));
			}
			if (currentSessionId !== null) release(currentSessionId);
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
					// The machine owns the revival cap; revivalsRef remains the hook's record of it.
					// setView stays the executor: it is what re-runs the session effect below.
					const readyState: PlaybackState = {
						phase: "ready",
						paused: pausedRef.current,
						revivals: revivalsRef.current,
						decodeRecoveryAttempted: recoveringRef.current,
					};
					const { state: next } = transitionPlayback(readyState, { type: "SESSION_LOST", positionSeconds: positionRef.current });
					if (next.phase === "failed") {
						setError(t().playerStartFailed());
					} else if (next.phase === "recovering") {
						revivalsRef.current = next.revivals;
						setView((latest) => (latest === undefined ? latest : { ...latest }));
					}
				}
			}
		};
		const timer = setInterval(() => {
			if (endedRef.current) return;
			detach(beat());
		}, current.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS);
		return () => {
			clearInterval(timer);
		};
	}, [session]);

	const flushProgress = useCallback((): void => {
		if (endedRef.current) return;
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
		endedRef.current = true;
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
			// A transcode already outputs the safest format; failing there is not a capability problem.
			if (recoveringRef.current) return true;
			const canRecover =
				sessionModeRef.current === "direct-stream" && escalateCompatibility(mediaFileId, classifyPlaybackFailure(engineMessage));
			const readyState: PlaybackState = {
				phase: "ready",
				paused: pausedRef.current,
				revivals: revivalsRef.current,
				decodeRecoveryAttempted: recoveringRef.current,
			};
			const { commands } = transitionPlayback(readyState, {
				type: "DECODE_FAILED",
				canRecover,
				positionSeconds: positionRef.current,
			});
			if (!commands.some((command) => command.type === "retryDecode")) return false;
			recoveringRef.current = true;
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
