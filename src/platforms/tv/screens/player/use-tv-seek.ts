import { useCallback, useEffect, useRef, useState } from "react";

import type { PlaybackClock } from "@/common/features/player/playback-clock";
import { clampSeekTarget, formatTime } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";

import { createSeekToastStore } from "./seek-toast-store";
import { createSeekHold } from "./tv-seek-hold";

/** Taps closer together than this are one seek. */
const COMMIT_AFTER_RELEASE_MS = 350;
const COMMIT_WITHOUT_RELEASE_MS = 1200;
/** The preview stays until playback gets this close to it, so the bar does not jump back while the server seeks. */
const ARRIVED_WITHIN_SECONDS = 5;
const ARRIVAL_TIMEOUT_MS = 5000;

interface TvSeekOptions {
	applySeek: (target: number) => void;
	readCurrentSeconds: () => number;
	shownDuration: number;
	clock: PlaybackClock;
}

export function useTvSeek({ applySeek, readCurrentSeconds, shownDuration, clock }: TvSeekOptions) {
	const [store] = useState(() => createSeekToastStore());
	const [hold] = useState(() => createSeekHold());
	const [previewSeconds, setPreviewSeconds] = useState<number | null>(null);
	const previewRef = useRef<number | null>(null);
	const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const stopWaitingRef = useRef<(() => void) | null>(null);
	// The deferred commit must use the values of the latest render: a server seek changes both.
	const applySeekRef = useRef(applySeek);
	const readRef = useRef(readCurrentSeconds);
	useEffect(() => {
		applySeekRef.current = applySeek;
		readRef.current = readCurrentSeconds;
	}, [applySeek, readCurrentSeconds]);

	const cancelPending = useCallback((): void => {
		if (commitTimerRef.current !== null) clearTimeout(commitTimerRef.current);
		commitTimerRef.current = null;
		stopWaitingRef.current?.();
		stopWaitingRef.current = null;
	}, []);

	useEffect(
		() => () => {
			cancelPending();
			store.dispose();
		},
		[cancelPending, store],
	);

	const commit = useCallback((): void => {
		const target = previewRef.current;
		if (target === null) return;
		cancelPending();
		const settle = (): void => {
			cancelPending();
			previewRef.current = null;
			setPreviewSeconds(null);
		};
		const unsubscribe = clock.subscribe(() => {
			if (Math.abs(readRef.current() - target) < ARRIVED_WITHIN_SECONDS) settle();
		});
		const timeout = setTimeout(settle, ARRIVAL_TIMEOUT_MS);
		stopWaitingRef.current = () => {
			unsubscribe();
			clearTimeout(timeout);
		};
		applySeekRef.current(target);
	}, [cancelPending, clock]);

	const seekBy = useCallback(
		(deltaSeconds: number): void => {
			const step = hold.press(deltaSeconds < 0 ? -1 : 1, Date.now());
			if (step === null) return;
			const target = clampSeekTarget((previewRef.current ?? readRef.current()) + step, shownDuration);
			cancelPending();
			previewRef.current = target;
			setPreviewSeconds(target);
			store.show({ label: step < 0 ? t().playerSeekBack() : t().playerSeekForward(), time: formatTime(target) });
			commitTimerRef.current = setTimeout(commit, COMMIT_WITHOUT_RELEASE_MS);
		},
		[cancelPending, commit, hold, shownDuration, store],
	);

	const releaseSeek = useCallback((): void => {
		hold.release();
		// Only a commit that is still waiting is moved up; one already sent is left alone.
		if (commitTimerRef.current === null) return;
		clearTimeout(commitTimerRef.current);
		commitTimerRef.current = setTimeout(commit, COMMIT_AFTER_RELEASE_MS);
	}, [commit, hold]);

	return { seekToastStore: store, previewSeconds, seekBy, releaseSeek };
}
