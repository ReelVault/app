import { describe, expect, test } from "bun:test";
import { MAX_PLAYBACK_SESSION_REVIVALS, type PlaybackState, transitionPlayback } from "../src/common/features/player/playback-machine";

const preparing: PlaybackState = { phase: "preparing", revivals: 0, decodeRecoveryAttempted: false };
const ready: PlaybackState = { phase: "ready", paused: false, revivals: 0, decodeRecoveryAttempted: false };
const switching: PlaybackState = { phase: "switching", paused: true, revivals: 1, decodeRecoveryAttempted: false, positionSeconds: 120 };
const recoveringLost: PlaybackState = {
	phase: "recovering",
	reason: "session-lost",
	paused: false,
	revivals: 1,
	decodeRecoveryAttempted: false,
	positionSeconds: 120,
};
const recoveringDecode: PlaybackState = {
	phase: "recovering",
	reason: "decode-failure",
	paused: true,
	revivals: 0,
	decodeRecoveryAttempted: true,
	positionSeconds: 120,
};

describe("loadingView", () => {
	test("VIEW_LOADED prepares a session", () => {
		const { state, commands } = transitionPlayback({ phase: "loadingView" }, { type: "VIEW_LOADED" });
		expect(state).toEqual({ phase: "preparing", revivals: 0, decodeRecoveryAttempted: false });
		expect(commands).toEqual([{ type: "openSession" }]);
	});

	test("VIEW_FAILED fails without commands", () => {
		const { state, commands } = transitionPlayback({ phase: "loadingView" }, { type: "VIEW_FAILED" });
		expect(state).toEqual({ phase: "failed" });
		expect(commands).toEqual([]);
	});

	test("TEARDOWN ends with nothing to release", () => {
		const { state, commands } = transitionPlayback({ phase: "loadingView" }, { type: "TEARDOWN" });
		expect(state).toEqual({ phase: "ended" });
		expect(commands).toEqual([]);
	});

	test("session and playback events are ignored before the view loads", () => {
		const loading: PlaybackState = { phase: "loadingView" };
		for (const event of [
			{ type: "SESSION_CREATED" },
			{ type: "SEEK_REQUESTED", targetSeconds: 10 },
			{ type: "SESSION_LOST", positionSeconds: 10 },
			{ type: "ENDED" },
		] as const) {
			const { state, commands } = transitionPlayback(loading, event);
			expect(state).toBe(loading);
			expect(commands).toEqual([]);
		}
	});
});

describe("preparing", () => {
	test("SESSION_CREATED becomes ready playing and starts keep-alive", () => {
		const { state, commands } = transitionPlayback(preparing, { type: "SESSION_CREATED" });
		expect(state).toEqual({ phase: "ready", paused: false, revivals: 0, decodeRecoveryAttempted: false });
		expect(commands).toEqual([{ type: "keepAlive" }]);
	});

	test("SESSION_CREATE_FAILED fails", () => {
		const { state, commands } = transitionPlayback(preparing, { type: "SESSION_CREATE_FAILED" });
		expect(state).toEqual({ phase: "failed" });
		expect(commands).toEqual([]);
	});

	test("TEARDOWN releases the in-flight session", () => {
		const { state, commands } = transitionPlayback(preparing, { type: "TEARDOWN" });
		expect(state).toEqual({ phase: "ended" });
		expect(commands).toEqual([{ type: "release" }]);
	});

	test("switch, seek and pause before the first session are absorbed", () => {
		for (const event of [
			{ type: "SWITCH_REQUESTED", positionSeconds: 10 },
			{ type: "SEEK_REQUESTED", targetSeconds: 10 },
			{ type: "SET_PAUSED", paused: true },
			{ type: "SESSION_LOST", positionSeconds: 10 },
			{ type: "DECODE_FAILED", canRecover: true, positionSeconds: 10 },
			{ type: "ENDED" },
		] as const) {
			const { state, commands } = transitionPlayback(preparing, event);
			expect(state).toBe(preparing);
			expect(commands).toEqual([]);
		}
	});
});

describe("ready", () => {
	test("SET_PAUSED toggles playing and paused", () => {
		expect(transitionPlayback(ready, { type: "SET_PAUSED", paused: true }).state).toEqual({ ...ready, paused: true });
		expect(transitionPlayback({ ...ready, paused: true }, { type: "SET_PAUSED", paused: false }).state).toEqual({
			...ready,
			paused: false,
		});
	});

	test("SEEK_REQUESTED emits a seek and stays ready", () => {
		const { state, commands } = transitionPlayback(ready, { type: "SEEK_REQUESTED", targetSeconds: 42 });
		expect(state).toBe(ready);
		expect(commands).toEqual([{ type: "seek", targetSeconds: 42 }]);
	});

	test("SWITCH_REQUESTED releases and reopens, keeping position and pause", () => {
		const { state, commands } = transitionPlayback(ready, { type: "SWITCH_REQUESTED", positionSeconds: 120 });
		expect(state).toEqual({ phase: "switching", paused: false, revivals: 0, decodeRecoveryAttempted: false, positionSeconds: 120 });
		expect(commands).toEqual([{ type: "release" }, { type: "openSession" }]);
	});

	test("SESSION_LOST below the revival cap recovers with a fresh session", () => {
		const { state, commands } = transitionPlayback(ready, { type: "SESSION_LOST", positionSeconds: 120 });
		expect(state).toEqual({
			phase: "recovering",
			reason: "session-lost",
			paused: false,
			revivals: 1,
			decodeRecoveryAttempted: false,
			positionSeconds: 120,
		});
		expect(commands).toEqual([{ type: "openSession" }]);
	});

	test("SESSION_LOST at the revival cap fails instead of looping", () => {
		const capped: PlaybackState = { ...ready, revivals: MAX_PLAYBACK_SESSION_REVIVALS };
		const { state, commands } = transitionPlayback(capped, { type: "SESSION_LOST", positionSeconds: 120 });
		expect(state).toEqual({ phase: "failed" });
		expect(commands).toEqual([]);
	});

	test("DECODE_FAILED that can recover retries decode into a fresh session", () => {
		const { state, commands } = transitionPlayback(ready, { type: "DECODE_FAILED", canRecover: true, positionSeconds: 120 });
		expect(state).toEqual({
			phase: "recovering",
			reason: "decode-failure",
			paused: false,
			revivals: 0,
			decodeRecoveryAttempted: true,
			positionSeconds: 120,
		});
		expect(commands).toEqual([{ type: "retryDecode" }, { type: "openSession" }]);
	});

	test("DECODE_FAILED that cannot recover is ignored", () => {
		const { state, commands } = transitionPlayback(ready, { type: "DECODE_FAILED", canRecover: false, positionSeconds: 120 });
		expect(state).toBe(ready);
		expect(commands).toEqual([]);
	});

	test("a second DECODE_FAILED after recovery was attempted is absorbed", () => {
		const attempted: PlaybackState = { ...ready, decodeRecoveryAttempted: true };
		const { state, commands } = transitionPlayback(attempted, { type: "DECODE_FAILED", canRecover: true, positionSeconds: 120 });
		expect(state).toBe(attempted);
		expect(commands).toEqual([]);
	});

	test("ENDED ends, TEARDOWN ends and releases", () => {
		expect(transitionPlayback(ready, { type: "ENDED" })).toEqual({ state: { phase: "ended" }, commands: [] });
		expect(transitionPlayback(ready, { type: "TEARDOWN" })).toEqual({
			state: { phase: "ended" },
			commands: [{ type: "release" }],
		});
	});

	test("late SESSION_CREATED is ignored", () => {
		const { state, commands } = transitionPlayback(ready, { type: "SESSION_CREATED" });
		expect(state).toBe(ready);
		expect(commands).toEqual([]);
	});
});

describe("switching", () => {
	test("SESSION_CREATED resumes the kept position past one second", () => {
		const { state, commands } = transitionPlayback(switching, { type: "SESSION_CREATED" });
		expect(state).toEqual({ phase: "ready", paused: true, revivals: 1, decodeRecoveryAttempted: false });
		expect(commands).toEqual([{ type: "keepAlive" }, { type: "seek", targetSeconds: 120 }]);
	});

	test("SESSION_CREATED at the start needs no resume seek", () => {
		const { commands } = transitionPlayback({ ...switching, positionSeconds: 1 }, { type: "SESSION_CREATED" });
		expect(commands).toEqual([{ type: "keepAlive" }]);
	});

	test("SESSION_CREATE_FAILED fails", () => {
		const { state, commands } = transitionPlayback(switching, { type: "SESSION_CREATE_FAILED" });
		expect(state).toEqual({ phase: "failed" });
		expect(commands).toEqual([]);
	});

	test("a new switch or seek retargets the pending resume position", () => {
		expect(transitionPlayback(switching, { type: "SWITCH_REQUESTED", positionSeconds: 30 }).state).toEqual({
			...switching,
			positionSeconds: 30,
		});
		expect(transitionPlayback(switching, { type: "SEEK_REQUESTED", targetSeconds: 45 }).state).toEqual({
			...switching,
			positionSeconds: 45,
		});
	});

	test("SET_PAUSED is remembered for the recreated session", () => {
		expect(transitionPlayback(switching, { type: "SET_PAUSED", paused: false }).state).toEqual({ ...switching, paused: false });
	});

	test("ENDED and stale failures are ignored while switching", () => {
		for (const event of [
			{ type: "ENDED" },
			{ type: "SESSION_LOST", positionSeconds: 10 },
			{ type: "DECODE_FAILED", canRecover: true, positionSeconds: 10 },
		] as const) {
			const { state, commands } = transitionPlayback(switching, event);
			expect(state).toBe(switching);
			expect(commands).toEqual([]);
		}
	});

	test("TEARDOWN ends and releases", () => {
		expect(transitionPlayback(switching, { type: "TEARDOWN" })).toEqual({
			state: { phase: "ended" },
			commands: [{ type: "release" }],
		});
	});
});

describe("recovering", () => {
	test("SESSION_CREATED after session loss resumes position and keep-alive", () => {
		const { state, commands } = transitionPlayback(recoveringLost, { type: "SESSION_CREATED" });
		expect(state).toEqual({ phase: "ready", paused: false, revivals: 1, decodeRecoveryAttempted: false });
		expect(commands).toEqual([{ type: "keepAlive" }, { type: "seek", targetSeconds: 120 }]);
	});

	test("SESSION_CREATED after decode recovery keeps the attempted flag", () => {
		const { state, commands } = transitionPlayback(recoveringDecode, { type: "SESSION_CREATED" });
		expect(state).toEqual({ phase: "ready", paused: true, revivals: 0, decodeRecoveryAttempted: true });
		expect(commands).toEqual([{ type: "keepAlive" }, { type: "seek", targetSeconds: 120 }]);
	});

	test("SESSION_CREATE_FAILED fails", () => {
		const { state, commands } = transitionPlayback(recoveringDecode, { type: "SESSION_CREATE_FAILED" });
		expect(state).toEqual({ phase: "failed" });
		expect(commands).toEqual([]);
	});

	test("further decode failures and session losses are absorbed as one failure", () => {
		for (const recovering of [recoveringLost, recoveringDecode]) {
			for (const event of [
				{ type: "DECODE_FAILED", canRecover: true, positionSeconds: 10 },
				{ type: "SESSION_LOST", positionSeconds: 10 },
				{ type: "ENDED" },
			] as const) {
				const { state, commands } = transitionPlayback(recovering, event);
				expect(state).toBe(recovering);
				expect(commands).toEqual([]);
			}
		}
	});

	test("seek and switch retarget the resume position, pause is remembered", () => {
		expect(transitionPlayback(recoveringLost, { type: "SEEK_REQUESTED", targetSeconds: 9 }).state).toEqual({
			...recoveringLost,
			positionSeconds: 9,
		});
		expect(transitionPlayback(recoveringLost, { type: "SWITCH_REQUESTED", positionSeconds: 11 }).state).toEqual({
			...recoveringLost,
			positionSeconds: 11,
		});
		expect(transitionPlayback(recoveringLost, { type: "SET_PAUSED", paused: true }).state).toEqual({
			...recoveringLost,
			paused: true,
		});
	});

	test("TEARDOWN ends and releases", () => {
		expect(transitionPlayback(recoveringLost, { type: "TEARDOWN" })).toEqual({
			state: { phase: "ended" },
			commands: [{ type: "release" }],
		});
	});
});

describe("terminal phases", () => {
	test("ended and failed ignore every event", () => {
		for (const terminal of [{ phase: "ended" }, { phase: "failed" }] as PlaybackState[]) {
			for (const event of [
				{ type: "VIEW_LOADED" },
				{ type: "SESSION_CREATED" },
				{ type: "SEEK_REQUESTED", targetSeconds: 10 },
				{ type: "SESSION_LOST", positionSeconds: 10 },
				{ type: "TEARDOWN" },
			] as const) {
				const { state, commands } = transitionPlayback(terminal, event);
				expect(state).toBe(terminal);
				expect(commands).toEqual([]);
			}
		}
	});
});

describe("revival and decode-recovery sequences", () => {
	test("repeated session loss recovers up to the cap, then fails", () => {
		let state: PlaybackState = ready;
		for (let revival = 1; revival <= MAX_PLAYBACK_SESSION_REVIVALS; revival += 1) {
			const lost = transitionPlayback(state, { type: "SESSION_LOST", positionSeconds: 120 });
			expect(lost.state).toMatchObject({ phase: "recovering", reason: "session-lost", revivals: revival });
			expect(lost.commands).toEqual([{ type: "openSession" }]);
			state = transitionPlayback(lost.state, { type: "SESSION_CREATED" }).state;
			expect(state).toMatchObject({ phase: "ready", revivals: revival });
		}
		const exhausted = transitionPlayback(state, { type: "SESSION_LOST", positionSeconds: 120 });
		expect(exhausted.state).toEqual({ phase: "failed" });
		expect(exhausted.commands).toEqual([]);
	});

	test("decode recovery happens once; the recreated session absorbs later failures", () => {
		const failed = transitionPlayback(ready, { type: "DECODE_FAILED", canRecover: true, positionSeconds: 120 });
		expect(failed.commands).toEqual([{ type: "retryDecode" }, { type: "openSession" }]);
		const recreated = transitionPlayback(failed.state, { type: "SESSION_CREATED" });
		expect(recreated.state).toEqual({ phase: "ready", paused: false, revivals: 0, decodeRecoveryAttempted: true });
		const again = transitionPlayback(recreated.state, { type: "DECODE_FAILED", canRecover: true, positionSeconds: 130 });
		expect(again.state).toBe(recreated.state);
		expect(again.commands).toEqual([]);
	});
});
