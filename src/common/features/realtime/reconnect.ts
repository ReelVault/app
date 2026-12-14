const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;
const STABLE_CONNECTION_MS = 5_000;

export interface ReconnectState {
	attempts: number;
	openedAt: number | undefined;
}

export const initialReconnectState: ReconnectState = { attempts: 0, openedAt: undefined };

export function reconnectOpened(state: ReconnectState, now: number): ReconnectState {
	return { attempts: state.attempts, openedAt: now };
}

export function reconnectClosed(state: ReconnectState, now: number): { state: ReconnectState; delayMs: number } {
	const attempts = state.openedAt !== undefined && now - state.openedAt >= STABLE_CONNECTION_MS ? 0 : state.attempts;
	return {
		state: { attempts: attempts + 1, openedAt: undefined },
		delayMs: Math.min(BASE_DELAY_MS * 2 ** attempts, MAX_DELAY_MS),
	};
}
