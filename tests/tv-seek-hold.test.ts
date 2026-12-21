import { describe, expect, test } from "bun:test";

import { createSeekHold } from "../src/platforms/tv/screens/player/tv-seek-hold";

/** Replays a key held for `durationMs`, repeating every 50 ms as Android does, and returns the steps taken. */
function holdKey(durationMs: number, direction: 1 | -1 = 1): number[] {
	const hold = createSeekHold();
	const steps: number[] = [];
	for (let now = 0; now <= durationMs; now += 50) {
		const step = hold.press(direction, now);
		if (step !== null) steps.push(step);
	}
	return steps;
}

describe("createSeekHold", () => {
	test("steps grow the longer the key is held", () => {
		const steps = holdKey(6000);

		expect([...new Set(steps)]).toEqual([10, 30, 60, 120]);
		expect(steps).toHaveLength(31);
		expect(holdKey(6000, -1).at(-1)).toBe(-120);
	});

	test("separate taps stay single steps", () => {
		const hold = createSeekHold();

		expect(hold.press(1, 0)).toBe(10);
		hold.release();
		expect(hold.press(1, 80)).toBe(10);
	});

	test("turning around or a lost release starts over", () => {
		const hold = createSeekHold();
		for (let now = 0; now <= 4000; now += 50) hold.press(1, now);

		expect(hold.press(-1, 4050)).toBe(-10);
		expect(hold.press(-1, 6000)).toBe(-10);
	});
});
