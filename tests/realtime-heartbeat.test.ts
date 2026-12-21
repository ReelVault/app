import { describe, expect, test } from "bun:test";

import { advanceHeartbeat, isPongFrame, nextHeartbeatDelayMs, receivePong, startHeartbeat } from "@/common/features/realtime/heartbeat";

describe("realtime heartbeat", () => {
	test("schedules the first ping 25 seconds after the socket opens", () => {
		expect(startHeartbeat(1_000)).toEqual({ nextPingAt: 26_000, pendingPingSince: undefined });
		expect(advanceHeartbeat(startHeartbeat(0), 24_999).step).toBe("idle");
	});

	test("sends a ping when due and then waits for its pong", () => {
		const due = advanceHeartbeat(startHeartbeat(0), 25_000);
		expect(due.step).toBe("ping");
		expect(due.state).toEqual({ nextPingAt: 25_000, pendingPingSince: 25_000 });
		expect(advanceHeartbeat(due.state, 34_999).step).toBe("idle");
	});

	test("declares the socket stale when no pong arrives within 10 seconds", () => {
		const pending = advanceHeartbeat(startHeartbeat(0), 25_000).state;
		expect(advanceHeartbeat(pending, 35_000).step).toBe("stale");
	});

	test("a pong clears the pending ping and schedules the next one 25 seconds later", () => {
		const answered = receivePong(30_000);
		expect(answered).toEqual({ nextPingAt: 55_000, pendingPingSince: undefined });
		expect(advanceHeartbeat(answered, 35_000).step).toBe("idle");
		expect(advanceHeartbeat(answered, 54_999).step).toBe("idle");
		expect(advanceHeartbeat(answered, 55_000).step).toBe("ping");
	});

	test("delay until the next ping counts down while idle", () => {
		expect(nextHeartbeatDelayMs(startHeartbeat(0), 0)).toBe(25_000);
		expect(nextHeartbeatDelayMs(startHeartbeat(0), 10_000)).toBe(15_000);
		expect(nextHeartbeatDelayMs(receivePong(30_000), 40_000)).toBe(15_000);
	});

	test("delay is zero once a ping is due", () => {
		expect(nextHeartbeatDelayMs(startHeartbeat(0), 25_000)).toBe(0);
		expect(nextHeartbeatDelayMs(startHeartbeat(0), 30_000)).toBe(0);
	});

	test("delay while a ping is pending counts down to the pong timeout", () => {
		const pending = advanceHeartbeat(startHeartbeat(0), 25_000).state;
		expect(nextHeartbeatDelayMs(pending, 25_000)).toBe(10_000);
		expect(nextHeartbeatDelayMs(pending, 34_999)).toBe(1);
		expect(nextHeartbeatDelayMs(pending, 35_000)).toBe(0);
		expect(nextHeartbeatDelayMs(pending, 40_000)).toBe(0);
	});

	test("recognises only pong frames", () => {
		expect(isPongFrame({ type: "pong", occurredAt: "2026-12-04T10:00:00.000Z" })).toBe(true);
		expect(isPongFrame({ type: "ping" })).toBe(false);
		expect(isPongFrame({ version: 1, type: "notification:created", seq: 4 })).toBe(false);
		expect(isPongFrame("pong")).toBe(false);
		expect(isPongFrame(null)).toBe(false);
	});
});
