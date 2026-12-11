export interface SeekQueueState {
	inFlight: boolean;
	pending: number | null;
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
