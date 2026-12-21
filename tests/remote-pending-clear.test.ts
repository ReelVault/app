import { describe, expect, test } from "bun:test";

import { createPendingClear, type PendingTimers } from "@/platforms/phone/features/remote/pending-clear";

const SETTLE_MS = 4_000;

function manualClock(): { timers: PendingTimers<number>; advance: (ms: number) => void } {
	let now = 0;
	let nextId = 0;
	const scheduled = new Map<number, { at: number; callback: () => void }>();
	return {
		timers: {
			setTimeout: (callback, delayMs) => {
				nextId += 1;
				scheduled.set(nextId, { at: now + delayMs, callback });
				return nextId;
			},
			clearTimeout: (handle) => {
				scheduled.delete(handle);
			},
		},
		advance(ms) {
			now += ms;
			const due = [...scheduled.entries()].filter(([, timer]) => timer.at <= now).toSorted((a, b) => a[1].at - b[1].at || a[0] - b[0]);
			for (const [id, timer] of due) {
				if (!scheduled.delete(id)) continue;
				timer.callback();
			}
		},
	};
}

describe("createPendingClear", () => {
	test("a rescheduled channel keeps its newer value past the earlier timer", () => {
		const clock = manualClock();
		const pendingClear = createPendingClear(clock.timers);
		const cleared: string[] = [];

		pendingClear.schedule("position", SETTLE_MS, () => cleared.push("first"));
		clock.advance(3_000);
		pendingClear.schedule("position", SETTLE_MS, () => cleared.push("second"));
		clock.advance(1_000);

		expect(cleared).toEqual([]);
		clock.advance(3_000);
		expect(cleared).toEqual(["second"]);
	});

	test("channels settle independently", () => {
		const clock = manualClock();
		const pendingClear = createPendingClear(clock.timers);
		const cleared: string[] = [];

		pendingClear.schedule("position", SETTLE_MS, () => cleared.push("position"));
		pendingClear.schedule("paused", SETTLE_MS, () => cleared.push("paused"));
		clock.advance(3_000);
		pendingClear.schedule("position", SETTLE_MS, () => cleared.push("position-again"));
		clock.advance(1_000);

		expect(cleared).toEqual(["paused"]);
		clock.advance(3_000);
		expect(cleared).toEqual(["paused", "position-again"]);
	});

	test("cancelAll drops every pending clear", () => {
		const clock = manualClock();
		const pendingClear = createPendingClear(clock.timers);
		const cleared: string[] = [];

		pendingClear.schedule("position", SETTLE_MS, () => cleared.push("position"));
		pendingClear.schedule("paused", SETTLE_MS, () => cleared.push("paused"));
		pendingClear.cancelAll();
		clock.advance(10_000);

		expect(cleared).toEqual([]);
	});
});
