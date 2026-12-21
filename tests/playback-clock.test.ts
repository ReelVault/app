import { describe, expect, test } from "bun:test";

import { createPlaybackClock } from "@/common/features/player/playback-clock";

describe("createPlaybackClock", () => {
	test("starts at zero position and duration", () => {
		const clock = createPlaybackClock();

		expect(clock.getPosition()).toBe(0);
		expect(clock.getDuration()).toBe(0);
	});

	test("a changed position or duration notifies every subscriber", () => {
		const clock = createPlaybackClock();
		let first = 0;
		let second = 0;
		clock.subscribe(() => {
			first += 1;
		});
		clock.subscribe(() => {
			second += 1;
		});

		clock.setPosition(12.5);
		clock.setDuration(3600);

		expect(clock.getPosition()).toBe(12.5);
		expect(clock.getDuration()).toBe(3600);
		expect(first).toBe(2);
		expect(second).toBe(2);
	});

	test("writing the same value again notifies nobody", () => {
		const clock = createPlaybackClock();
		let calls = 0;
		clock.subscribe(() => {
			calls += 1;
		});

		clock.setPosition(5);
		clock.setPosition(5);
		clock.setDuration(60);
		clock.setDuration(60);

		expect(calls).toBe(2);
	});

	test("unsubscribing stops that listener only", () => {
		const clock = createPlaybackClock();
		let kept = 0;
		let dropped = 0;
		clock.subscribe(() => {
			kept += 1;
		});
		const unsubscribe = clock.subscribe(() => {
			dropped += 1;
		});

		clock.setPosition(1);
		unsubscribe();
		clock.setPosition(2);

		expect(kept).toBe(2);
		expect(dropped).toBe(1);
	});

	test("two clocks keep independent state", () => {
		const left = createPlaybackClock();
		const right = createPlaybackClock();

		left.setPosition(30);
		left.setDuration(120);

		expect(right.getPosition()).toBe(0);
		expect(right.getDuration()).toBe(0);
	});
});
