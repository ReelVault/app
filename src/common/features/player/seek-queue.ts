import { noop } from "@/common/lib/noop";

export interface SeekQueueState {
	inFlight: boolean;
	pending: number | null;
}

export interface SeekCommandQueue {
	/** Runs `run` after every previously enqueued seek settles; the caller gets its own result or rejection. */
	enqueueSeek: <T>(targetSeconds: number, run: (targetSeconds: number) => Promise<T>) => Promise<T>;
}

/**
 * Serial seek executor for the server seek path. Unlike {@link drainSeekQueue}
 * nothing is coalesced: each enqueued seek runs exactly once, in order, and a
 * rejection settles only its own caller without stalling the queue.
 */
export function createSeekCommandQueue(): SeekCommandQueue {
	let tail: Promise<void> = Promise.resolve();
	return {
		enqueueSeek<T>(targetSeconds: number, run: (targetSeconds: number) => Promise<T>): Promise<T> {
			const result = (async (): Promise<T> => {
				await tail;
				return run(targetSeconds);
			})();
			tail = (async (): Promise<void> => {
				try {
					await result;
				} catch {
					noop();
				}
			})();
			return result;
		},
	};
}

/** Drains the newest pending seek target, coalescing targets that arrive while a seek is in flight. */
export async function drainSeekQueue(state: SeekQueueState, run: (target: number) => Promise<void>): Promise<void> {
	state.inFlight = true;
	try {
		while (state.pending !== null) {
			const target = state.pending;
			state.pending = null;
			await run(target);
		}
	} finally {
		state.inFlight = false;
	}
}
