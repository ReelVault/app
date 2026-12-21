import type { MediaChapter } from "@reelvault/sdk/common";

import { findCueAt } from "@/common/lib/srt";

export const SEEK_STEP_SECONDS = 10;

const NEXT_EPISODE_WINDOW_SECONDS = 30;
const NEXT_EPISODE_MIN_POSITION_SECONDS = 10;

const SKIP_MARKER_TYPES = new Set(["intro", "credits", "recap"]);

const DOUBLE_TAP_WINDOW_MS = 300;

const HTTP_NOT_FOUND = 404;

export function pickHttpStatus(error: unknown): number | null {
	if (typeof error !== "object" || error === null) return null;
	if ("status" in error && typeof error.status === "number") return error.status;
	if ("statusCode" in error && typeof error.statusCode === "number") return error.statusCode;
	return null;
}

export interface ConflictRetryOptions<T> {
	attempt: () => Promise<T>;
	isConflict: (error: unknown) => boolean;
	isCancelled: () => boolean;
	delaysMs: readonly number[];
	wait: (ms: number) => Promise<void>;
}

/**
 * Retries an operation only on conflict, backing off between attempts. Returns
 * undefined as soon as the caller reports it is gone, so a cancelled operation
 * never starts another attempt.
 */
export async function retryOnConflict<T>({
	attempt,
	isConflict,
	isCancelled,
	delaysMs,
	wait,
}: ConflictRetryOptions<T>): Promise<T | undefined> {
	if (isCancelled()) return undefined;
	for (const delay of delaysMs) {
		try {
			return await attempt();
		} catch (error: unknown) {
			if (!isConflict(error)) throw error;
			await wait(delay);
			if (isCancelled()) return undefined;
		}
	}
	return attempt();
}

export async function releasePlaybackSession(release: () => Promise<unknown>): Promise<void> {
	try {
		await release();
	} catch (error: unknown) {
		if (pickHttpStatus(error) !== HTTP_NOT_FOUND) console.warn("Playback session release failed", error);
	}
}

export function formatTime(totalSeconds: number): string {
	const seconds = Math.max(0, Math.floor(totalSeconds));
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);
	const hh = String(hours).padStart(2, "0");
	const mm = String(minutes % 60).padStart(2, "0");
	const ss = String(seconds % 60).padStart(2, "0");
	return hours > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface SkipMarker {
	id: string;
	type: string;
	startSeconds: number;
	endSeconds: number;
}

export function findActiveMarker(markers: readonly SkipMarker[], positionSeconds: number): SkipMarker | null {
	return (
		markers.find(
			(marker) => SKIP_MARKER_TYPES.has(marker.type) && positionSeconds >= marker.startSeconds && positionSeconds < marker.endSeconds,
		) ?? null
	);
}

function autoSkipFor(markerType: string, prefs: { intro: boolean; credits: boolean; recap: boolean }): boolean {
	if (markerType === "intro") return prefs.intro;
	if (markerType === "credits") return prefs.credits;
	return prefs.recap;
}

export function takeAutoSkipMarker(
	markers: readonly SkipMarker[],
	positionSeconds: number,
	skipped: Set<string>,
	prefs: { intro: boolean; credits: boolean; recap: boolean },
): SkipMarker | null {
	const marker = findActiveMarker(markers, positionSeconds);
	if (marker === null || skipped.has(marker.id)) return null;
	if (!autoSkipFor(marker.type, prefs)) return null;
	skipped.add(marker.id);
	return marker;
}

export function createTapTimer() {
	let timer: ReturnType<typeof setTimeout> | null = null;
	return {
		set(callback: () => void, delay: number): void {
			if (timer !== null) clearTimeout(timer);
			timer = setTimeout(() => {
				timer = null;
				callback();
			}, delay);
		},
		clear(): void {
			if (timer !== null) {
				clearTimeout(timer);
				timer = null;
			}
		},
	};
}

export function handlePlayerTap({
	locationX,
	windowWidth,
	lastTapRef,
	tapTimer,
	seekBy,
	setControlsVisible,
	bumpInteraction,
}: {
	locationX: number;
	windowWidth: number;
	lastTapRef: { current: { time: number; side: "left" | "right" } | null };
	tapTimer: ReturnType<typeof createTapTimer>;
	seekBy: (deltaSeconds: number) => void;
	setControlsVisible: (update: (visible: boolean) => boolean) => void;
	bumpInteraction: () => void;
}): void {
	const now = Date.now();
	const side: "left" | "right" = locationX < windowWidth / 2 ? "left" : "right";
	const last = lastTapRef.current;
	if (last !== null && now - last.time <= DOUBLE_TAP_WINDOW_MS && last.side === side) {
		lastTapRef.current = null;
		tapTimer.clear();
		seekBy(side === "left" ? -SEEK_STEP_SECONDS : SEEK_STEP_SECONDS);
		return;
	}
	lastTapRef.current = { time: now, side };
	tapTimer.set(() => {
		lastTapRef.current = null;
		setControlsVisible((visible) => !visible);
		bumpInteraction();
	}, DOUBLE_TAP_WINDOW_MS);
}

export function findChapterIndex(chapters: MediaChapter[], seconds: number): number {
	let index = -1;
	for (const [position, chapter] of chapters.entries()) {
		if (chapter.startSeconds <= seconds) index = position;
	}
	return index;
}

export function isNearEnd(shownDuration: number, nextEpisode: unknown, absolutePosition: number): boolean {
	return (
		shownDuration > 0 &&
		nextEpisode !== null &&
		absolutePosition > NEXT_EPISODE_MIN_POSITION_SECONDS &&
		shownDuration - absolutePosition <= NEXT_EPISODE_WINDOW_SECONDS
	);
}

export function shownDurationFor(viewDuration: number | null | undefined, engineDuration: number): number {
	return viewDuration !== undefined && viewDuration !== null && viewDuration > 0 ? viewDuration : engineDuration;
}

/** An end event this far before the real end means a partial playlist, not a finished title. */
const SPURIOUS_END_MARGIN_SECONDS = 20;

export function isSpuriousEnd(shownDuration: number, currentSeconds: number): boolean {
	return shownDuration > 0 && currentSeconds < shownDuration - SPURIOUS_END_MARGIN_SECONDS;
}

export function clampSeekTarget(targetSeconds: number, shownDuration: number): number {
	return Math.min(Math.max(0, targetSeconds), shownDuration > 0 ? shownDuration : Number.POSITIVE_INFINITY);
}

export function shouldShowNextEpisode(nearEnd: boolean, ended: boolean, controlsVisible: boolean): boolean {
	return nearEnd && !ended && controlsVisible;
}

export function controlsHeldByInteraction(holds: {
	paused: boolean;
	ended: boolean;
	scrubbing: boolean;
	pickerOpen: boolean;
	chaptersOpen: boolean;
}): boolean {
	return holds.paused || holds.ended || holds.scrubbing || holds.pickerOpen || holds.chaptersOpen;
}

export function playNextEpisode(router: { replace: (path: string) => void }, nextEpisode: { mediaFileId: string } | null): void {
	if (nextEpisode !== null) router.replace(`/player/${nextEpisode.mediaFileId}`);
}

export function findVisibleCue(
	cues: Parameters<typeof findCueAt>[0],
	visible: boolean,
	positionMs: number,
): ReturnType<typeof findCueAt> | null {
	return visible ? findCueAt(cues, positionMs) : null;
}

/** Image-based tracks (PGS, VobSub) have no text to show, so they are left out. */
export function textSubtitles<T extends { extractable?: boolean }>(subtitles: readonly T[] | undefined): T[] {
	return (subtitles ?? []).filter((subtitle) => subtitle.extractable !== false);
}

/** The track whose text must be loaded — embedded tracks too, the HLS stream does not carry them. */
export function subtitleContentId(
	subtitles: ReadonlyArray<{ id: string; extractable?: boolean }> | undefined,
	activeId: string | null,
): string | undefined {
	return textSubtitles(subtitles).find((subtitle) => subtitle.id === activeId)?.id;
}
