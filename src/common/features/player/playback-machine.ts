// Pure playback lifecycle: states, events and the commands a transition asks
// the hook to execute. No React, no I/O — capability escalation and error
// translation stay in the caller; events carry their outcomes (`canRecover`).
export const MAX_PLAYBACK_SESSION_REVIVALS = 2;

// Re-creating a session resumes the local offset only past this position,
// matching the pending-seek guard in the session effect it replaces.
const RECREATE_SEEK_MIN_POSITION_SECONDS = 1;

export type PlaybackState =
	| { phase: "loadingView" }
	| { phase: "preparing"; revivals: number; decodeRecoveryAttempted: boolean }
	| { phase: "ready"; paused: boolean; revivals: number; decodeRecoveryAttempted: boolean }
	| {
			phase: "switching";
			paused: boolean;
			revivals: number;
			decodeRecoveryAttempted: boolean;
			positionSeconds: number;
	  }
	| {
			phase: "recovering";
			reason: "session-lost" | "decode-failure";
			paused: boolean;
			revivals: number;
			decodeRecoveryAttempted: boolean;
			positionSeconds: number;
	  }
	| { phase: "ended" }
	| { phase: "failed" };

export type PlaybackEvent =
	| { type: "VIEW_LOADED" }
	| { type: "VIEW_FAILED" }
	| { type: "SESSION_CREATED" }
	| { type: "SESSION_CREATE_FAILED" }
	| { type: "SET_PAUSED"; paused: boolean }
	| { type: "SWITCH_REQUESTED"; positionSeconds: number }
	| { type: "SEEK_REQUESTED"; targetSeconds: number }
	| { type: "SESSION_LOST"; positionSeconds: number }
	| { type: "DECODE_FAILED"; canRecover: boolean; positionSeconds: number }
	| { type: "ENDED" }
	| { type: "TEARDOWN" };

export type PlaybackCommand =
	| { type: "openSession" }
	| { type: "keepAlive" }
	| { type: "seek"; targetSeconds: number }
	| { type: "release" }
	| { type: "retryDecode" };

export interface PlaybackTransition {
	state: PlaybackState;
	commands: PlaybackCommand[];
}

export const initialPlaybackState: PlaybackState = { phase: "loadingView" };

function unchanged(state: PlaybackState): PlaybackTransition {
	return { state, commands: [] };
}

function recreateSeek(positionSeconds: number): PlaybackCommand[] {
	return positionSeconds > RECREATE_SEEK_MIN_POSITION_SECONDS ? [{ type: "seek", targetSeconds: positionSeconds }] : [];
}

function transitionLoadingView(state: Extract<PlaybackState, { phase: "loadingView" }>, event: PlaybackEvent): PlaybackTransition {
	if (event.type === "VIEW_LOADED") {
		return {
			state: { phase: "preparing", revivals: 0, decodeRecoveryAttempted: false },
			commands: [{ type: "openSession" }],
		};
	}
	if (event.type === "VIEW_FAILED") return { state: { phase: "failed" }, commands: [] };
	if (event.type === "TEARDOWN") return { state: { phase: "ended" }, commands: [] };
	return unchanged(state);
}

function transitionPreparing(state: Extract<PlaybackState, { phase: "preparing" }>, event: PlaybackEvent): PlaybackTransition {
	if (event.type === "SESSION_CREATED") {
		return {
			state: { phase: "ready", paused: false, revivals: state.revivals, decodeRecoveryAttempted: state.decodeRecoveryAttempted },
			commands: [{ type: "keepAlive" }],
		};
	}
	if (event.type === "SESSION_CREATE_FAILED") return { state: { phase: "failed" }, commands: [] };
	if (event.type === "TEARDOWN") return { state: { phase: "ended" }, commands: [{ type: "release" }] };
	// SWITCH/SEEK before the first session lands are picked up by the pending
	// create and the screen seek queue respectively; nothing to do here.
	return unchanged(state);
}

function transitionReady(state: Extract<PlaybackState, { phase: "ready" }>, event: PlaybackEvent): PlaybackTransition {
	if (event.type === "SET_PAUSED") return { state: { ...state, paused: event.paused }, commands: [] };
	if (event.type === "SEEK_REQUESTED") return { state, commands: [{ type: "seek", targetSeconds: event.targetSeconds }] };
	if (event.type === "SWITCH_REQUESTED") {
		return {
			state: {
				phase: "switching",
				paused: state.paused,
				revivals: state.revivals,
				decodeRecoveryAttempted: state.decodeRecoveryAttempted,
				positionSeconds: event.positionSeconds,
			},
			commands: [{ type: "release" }, { type: "openSession" }],
		};
	}
	if (event.type === "SESSION_LOST") {
		if (state.revivals >= MAX_PLAYBACK_SESSION_REVIVALS) return { state: { phase: "failed" }, commands: [] };
		return {
			state: {
				phase: "recovering",
				reason: "session-lost",
				paused: state.paused,
				revivals: state.revivals + 1,
				decodeRecoveryAttempted: state.decodeRecoveryAttempted,
				positionSeconds: event.positionSeconds,
			},
			commands: [{ type: "openSession" }],
		};
	}
	if (event.type === "DECODE_FAILED") {
		// A second failure after a recovery attempt is absorbed: the replacement
		// session is already the safest configuration available.
		if (!event.canRecover || state.decodeRecoveryAttempted) return unchanged(state);
		return {
			state: {
				phase: "recovering",
				reason: "decode-failure",
				paused: state.paused,
				revivals: state.revivals,
				decodeRecoveryAttempted: true,
				positionSeconds: event.positionSeconds,
			},
			commands: [{ type: "retryDecode" }, { type: "openSession" }],
		};
	}
	if (event.type === "ENDED") return { state: { phase: "ended" }, commands: [] };
	if (event.type === "TEARDOWN") return { state: { phase: "ended" }, commands: [{ type: "release" }] };
	return unchanged(state);
}

function recreated(
	state: Extract<PlaybackState, { phase: "switching" }> | Extract<PlaybackState, { phase: "recovering" }>,
): PlaybackTransition {
	return {
		state: {
			phase: "ready",
			paused: state.paused,
			revivals: state.revivals,
			decodeRecoveryAttempted: state.decodeRecoveryAttempted,
		},
		commands: [{ type: "keepAlive" }, ...recreateSeek(state.positionSeconds)],
	};
}

function transitionSwitching(state: Extract<PlaybackState, { phase: "switching" }>, event: PlaybackEvent): PlaybackTransition {
	if (event.type === "SESSION_CREATED") return recreated(state);
	if (event.type === "SESSION_CREATE_FAILED") return { state: { phase: "failed" }, commands: [] };
	if (event.type === "SWITCH_REQUESTED") return { state: { ...state, positionSeconds: event.positionSeconds }, commands: [] };
	if (event.type === "SEEK_REQUESTED") return { state: { ...state, positionSeconds: event.targetSeconds }, commands: [] };
	if (event.type === "SET_PAUSED") return { state: { ...state, paused: event.paused }, commands: [] };
	if (event.type === "TEARDOWN") return { state: { phase: "ended" }, commands: [{ type: "release" }] };
	return unchanged(state);
}

function transitionRecovering(state: Extract<PlaybackState, { phase: "recovering" }>, event: PlaybackEvent): PlaybackTransition {
	if (event.type === "SESSION_CREATED") return recreated(state);
	if (event.type === "SESSION_CREATE_FAILED") return { state: { phase: "failed" }, commands: [] };
	if (event.type === "SEEK_REQUESTED") return { state: { ...state, positionSeconds: event.targetSeconds }, commands: [] };
	if (event.type === "SWITCH_REQUESTED") return { state: { ...state, positionSeconds: event.positionSeconds }, commands: [] };
	if (event.type === "SET_PAUSED") return { state: { ...state, paused: event.paused }, commands: [] };
	if (event.type === "TEARDOWN") return { state: { phase: "ended" }, commands: [{ type: "release" }] };
	// Further SESSION_LOST / DECODE_FAILED while recovering are one failure.
	return unchanged(state);
}

/** Total transition function: an event that does not apply returns the same state with no commands. */
export function transitionPlayback(state: PlaybackState, event: PlaybackEvent): PlaybackTransition {
	if (state.phase === "loadingView") return transitionLoadingView(state, event);
	if (state.phase === "preparing") return transitionPreparing(state, event);
	if (state.phase === "ready") return transitionReady(state, event);
	if (state.phase === "switching") return transitionSwitching(state, event);
	if (state.phase === "recovering") return transitionRecovering(state, event);
	return unchanged(state);
}
