import { describe, expect, test } from "bun:test";
import { advanceHeartbeat, isPongFrame, receivePong, startHeartbeat } from "@/common/features/realtime/heartbeat";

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

	test("recognises only pong frames", () => {
		expect(isPongFrame({ type: "pong", occurredAt: "2026-12-04T10:00:00.000Z" })).toBe(true);
		expect(isPongFrame({ type: "ping" })).toBe(false);
		expect(isPongFrame({ version: 1, type: "notification:created", seq: 4 })).toBe(false);
		expect(isPongFrame("pong")).toBe(false);
		expect(isPongFrame(null)).toBe(false);
	});
});
