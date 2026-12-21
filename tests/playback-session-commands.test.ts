import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";

import {
	dispatchPlaybackCommandEvent,
	isPlaybackCommandEvent,
	type PlaybackCommandEvent,
	replayPlaybackSessionSubscriptions,
	setPlaybackSessionTransport,
	subscribePlaybackSessionCommands,
} from "@/common/features/realtime/playback-session-commands";

const frames: string[] = [];
const cleanups: Array<() => void> = [];

function subscribe(sessionId: string, listener: (event: PlaybackCommandEvent) => void = () => undefined): () => void {
	const cleanup = subscribePlaybackSessionCommands(sessionId, listener);
	cleanups.push(cleanup);
	return cleanup;
}

beforeEach(() => {
	frames.length = 0;
	setPlaybackSessionTransport((frame) => frames.push(frame));
});

afterEach(() => {
	for (const cleanup of cleanups) cleanup();
	cleanups.length = 0;
	setPlaybackSessionTransport(null);
});

describe("playback session commands", () => {
	test("subscribes once per session and unsubscribes after the last listener", () => {
		const first = subscribe("session-1");
		const second = subscribe("session-1");

		expect(frames).toEqual([JSON.stringify({ type: "subscribe_session", sessionId: "session-1" })]);

		first();
		expect(frames).toHaveLength(1);

		second();
		expect(frames).toEqual([
			JSON.stringify({ type: "subscribe_session", sessionId: "session-1" }),
			JSON.stringify({ type: "unsubscribe_session", sessionId: "session-1" }),
		]);
	});

	test("replays active subscriptions after a reconnect", () => {
		setPlaybackSessionTransport(null);
		subscribe("session-1");
		subscribe("session-2");
		expect(frames).toEqual([]);

		setPlaybackSessionTransport((frame) => frames.push(frame));
		replayPlaybackSessionSubscriptions();

		expect(frames).toEqual([
			JSON.stringify({ type: "subscribe_session", sessionId: "session-1" }),
			JSON.stringify({ type: "subscribe_session", sessionId: "session-2" }),
		]);
	});

	test("a throwing transport sender cannot throw out of subscribe, replay or unsubscribe", () => {
		const warn = spyOn(console, "warn").mockImplementation(() => undefined);
		try {
			subscribe("session-1");
			const cleanup = subscribe("session-2");
			setPlaybackSessionTransport(() => {
				throw new Error("socket is closing");
			});

			expect(() => subscribe("session-3")).not.toThrow();
			expect(() => replayPlaybackSessionSubscriptions()).not.toThrow();
			expect(() => cleanup()).not.toThrow();
		} finally {
			warn.mockRestore();
		}
	});

	test("delivers commands only to the matching session and isolates failing listeners", () => {
		const warn = spyOn(console, "warn").mockImplementation(() => undefined);
		const received: string[] = [];
		const event: PlaybackCommandEvent = { sessionId: "session-1", command: { type: "pause" } };

		subscribe("session-1", () => {
			throw new Error("listener failed");
		});
		subscribe("session-1", (delivered) => received.push(`${delivered.sessionId}:${delivered.command.type}`));
		subscribe("session-2", (delivered) => received.push(`${delivered.sessionId}:${delivered.command.type}`));

		dispatchPlaybackCommandEvent(event);

		expect(received).toEqual(["session-1:pause"]);
		expect(warn).toHaveBeenCalledTimes(1);
		warn.mockRestore();
	});

	test("rejects malformed command events and accepts every server command type", () => {
		for (const command of [
			{ type: "play" },
			{ type: "pause" },
			{ type: "stop" },
			{ type: "seek", position: 30 },
			{ type: "seek", relative: -10 },
			{ type: "setVolume", volume: 0.5 },
		]) {
			expect(isPlaybackCommandEvent({ sessionId: "session-1", command })).toBe(true);
		}

		for (const invalid of [
			null,
			{},
			{ sessionId: "", command: { type: "play" } },
			{ sessionId: "session-1" },
			{ sessionId: "session-1", command: { type: "unknown" } },
			{ sessionId: "session-1", command: { type: "seek", position: "10" } },
			{ sessionId: "session-1", command: { type: "seek", relative: null } },
			{ sessionId: "session-1", command: { type: "setVolume", volume: "loud" } },
		]) {
			expect(isPlaybackCommandEvent(invalid)).toBe(false);
		}
	});
});
