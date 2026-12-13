export type PendingChannel = "position" | "paused";

export interface PendingTimers<Handle> {
	setTimeout: (callback: () => void, delayMs: number) => Handle;
	clearTimeout: (handle: Handle) => void;
}

export interface PendingClear {
	/** Replaces any pending clear on the channel, so an earlier timer cannot wipe the newer optimistic value. */
	schedule: (channel: PendingChannel, delayMs: number, clear: () => void) => void;
	cancelAll: () => void;
}

const defaultTimers: PendingTimers<ReturnType<typeof setTimeout>> = {
	setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
	clearTimeout: (handle) => clearTimeout(handle),
};

export function createPendingClear<Handle>(timers?: PendingTimers<Handle>): PendingClear {
	return timers === undefined ? createWith(defaultTimers) : createWith(timers);
}

function createWith<Handle>(timers: PendingTimers<Handle>): PendingClear {
	const handles = new Map<PendingChannel, Handle>();
	return {
		schedule(channel, delayMs, clear) {
			const previous = handles.get(channel);
			if (previous !== undefined) timers.clearTimeout(previous);
			const handle = timers.setTimeout(() => {
				if (handles.get(channel) === handle) handles.delete(channel);
				clear();
			}, delayMs);
			handles.set(channel, handle);
		},
		cancelAll() {
			for (const handle of handles.values()) timers.clearTimeout(handle);
			handles.clear();
		},
	};
}
