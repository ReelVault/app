import { SEEK_STEP_SECONDS } from "@/common/features/player/player-logic";

/** Android repeats a held key every ~50 ms; stepping on each repeat would cross a film in seconds. */
const STEP_INTERVAL_MS = 200;
/** Longer than the OS delay before a held key starts repeating: a silence this long means the release was lost. */
const HOLD_EXPIRY_MS = 1000;

/** Longest hold first. */
const HOLD_STAGES = [
	{ afterMs: 5000, seconds: 120 },
	{ afterMs: 3000, seconds: 60 },
	{ afterMs: 1500, seconds: 30 },
] as const;

export interface SeekHold {
	/** Seconds to move for a key-down of a seek key, or null for a repeat that is not due yet. */
	press: (direction: 1 | -1, nowMs: number) => number | null;
	release: () => void;
}

export function createSeekHold(): SeekHold {
	let held: { direction: 1 | -1; startedAt: number; steppedAt: number; seenAt: number } | null = null;
	return {
		press: (direction, nowMs) => {
			if (held === null || held.direction !== direction || nowMs - held.seenAt > HOLD_EXPIRY_MS) {
				held = { direction, startedAt: nowMs, steppedAt: nowMs, seenAt: nowMs };
				return direction * SEEK_STEP_SECONDS;
			}
			held.seenAt = nowMs;
			if (nowMs - held.steppedAt < STEP_INTERVAL_MS) return null;
			held.steppedAt = nowMs;
			const heldMs = nowMs - held.startedAt;
			return direction * (HOLD_STAGES.find((stage) => heldMs >= stage.afterMs)?.seconds ?? SEEK_STEP_SECONDS);
		},
		release: () => {
			held = null;
		},
	};
}
