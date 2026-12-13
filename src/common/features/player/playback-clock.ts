import { useSyncExternalStore } from "react";

export interface PlaybackClock {
	readonly subscribe: (listener: () => void) => () => void;
	readonly getPosition: () => number;
	readonly getDuration: () => number;
	readonly setPosition: (seconds: number) => void;
	readonly setDuration: (seconds: number) => void;
}

export function createPlaybackClock(): PlaybackClock {
	let position = 0;
	let duration = 0;
	const listeners = new Set<() => void>();
	const notify = (): void => {
		for (const listener of listeners) listener();
	};
	return {
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getPosition: () => position,
		getDuration: () => duration,
		setPosition: (seconds) => {
			if (seconds === position) return;
			position = seconds;
			notify();
		},
		setDuration: (seconds) => {
			if (seconds === duration) return;
			duration = seconds;
			notify();
		},
	};
}

export function usePlaybackPosition(clock: PlaybackClock): number {
	return useSyncExternalStore(clock.subscribe, clock.getPosition);
}

export function usePlaybackSeconds(clock: PlaybackClock): number {
	return useSyncExternalStore(clock.subscribe, () => Math.floor(clock.getPosition()));
}

export function usePlaybackDuration(clock: PlaybackClock): number {
	return useSyncExternalStore(clock.subscribe, clock.getDuration);
}

/**
 * A primitive derived from the clock: the component re-renders only when the derived value
 * changes, instead of on every position tick. Keep `select` primitive-valued.
 */
export function usePlaybackDerived<T extends string | number | boolean>(clock: PlaybackClock, select: () => T): T {
	return useSyncExternalStore(clock.subscribe, select);
}
