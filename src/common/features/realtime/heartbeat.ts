const PING_INTERVAL_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;

export interface HeartbeatState {
	readonly nextPingAt: number;
	readonly pendingPingSince: number | undefined;
}

type HeartbeatStep = "idle" | "ping" | "stale";

interface HeartbeatAdvance {
	readonly state: HeartbeatState;
	readonly step: HeartbeatStep;
}

export function startHeartbeat(now: number): HeartbeatState {
	return { nextPingAt: now + PING_INTERVAL_MS, pendingPingSince: undefined };
}

export function receivePong(now: number): HeartbeatState {
	return startHeartbeat(now);
}

export function nextHeartbeatDelayMs(state: HeartbeatState, now: number): number {
	const deadline = state.pendingPingSince !== undefined ? state.pendingPingSince + PONG_TIMEOUT_MS : state.nextPingAt;
	return Math.max(0, deadline - now);
}

export function advanceHeartbeat(state: HeartbeatState, now: number): HeartbeatAdvance {
	if (state.pendingPingSince !== undefined) {
		const step: HeartbeatStep = now - state.pendingPingSince >= PONG_TIMEOUT_MS ? "stale" : "idle";
		return { state, step };
	}
	if (now < state.nextPingAt) return { state, step: "idle" };
	return { state: { nextPingAt: state.nextPingAt, pendingPingSince: now }, step: "ping" };
}

export function isPongFrame(value: unknown): boolean {
	return typeof value === "object" && value !== null && "type" in value && value.type === "pong";
}
