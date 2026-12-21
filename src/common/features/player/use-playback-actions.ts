import { useCallback, useRef } from "react";

import { backOr, type BackOrRouter } from "@/common/lib/back-or";

interface PlaybackActionsPlayer {
	router: BackOrRouter;
	ended: boolean;
	pausedRef: { current: boolean };
	setPaused: (paused: boolean) => void;
	flushProgress: () => void;
}

/**
 * The pause/stop actions both player surfaces share verbatim: an ended player
 * ignores pause changes, pausing flushes progress, and stopping is latched so
 * a second stop (or a back press right after) cannot pop another screen. The
 * shared paused effect in `usePlayerScreen` carries the change to the session
 * heartbeat; `leavingRef` lets a surface's own back handling join the latch.
 */
export function usePlayerPlaybackActions(player: PlaybackActionsPlayer) {
	const { router, ended, pausedRef, setPaused, flushProgress } = player;
	const leavingRef = useRef(false);

	const setPlayback = useCallback(
		(next: boolean): void => {
			if (ended) return;
			pausedRef.current = next;
			setPaused(next);
			if (next) flushProgress();
		},
		[ended, flushProgress, pausedRef, setPaused],
	);

	const stopPlayback = useCallback((): void => {
		if (leavingRef.current) return;
		leavingRef.current = true;
		setPlayback(true);
		backOr(router, "/(main)/home");
	}, [router, setPlayback]);

	return { leavingRef, setPlayback, stopPlayback };
}
