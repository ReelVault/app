import { useSyncExternalStore } from "react";

import type { SubtitleCue } from "@/common/lib/srt";

import type { PlaybackClock } from "./playback-clock";
import { findVisibleCue } from "./player-logic";

export function useVisibleCueText(
	clock: PlaybackClock,
	streamStartTime: number,
	cues: readonly SubtitleCue[],
	visible: boolean,
	delayMs: number,
): string | undefined {
	return useSyncExternalStore(
		clock.subscribe,
		() => findVisibleCue(cues, visible, (streamStartTime + clock.getPosition()) * 1000 - delayMs)?.text,
	);
}
