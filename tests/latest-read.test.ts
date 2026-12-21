import { describe, expect, test } from "bun:test";

import { noop } from "@/common/lib/noop";
import { createLatestRead } from "@/platforms/phone/features/notifications/device/latest-read";

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveRead: (value: T) => void = noop;
	const promise = new Promise<T>((resolve) => {
		resolveRead = resolve;
	});
	return { promise, resolve: resolveRead };
}

describe("createLatestRead", () => {
	test("a later read wins even when an earlier one resolves after it", async () => {
		const first = deferred<string>();
		const second = deferred<string>();
		let reads = 0;
		const applied: string[] = [];
		const latest = createLatestRead(
			() => {
				reads += 1;
				return reads === 1 ? first.promise : second.promise;
			},
			(value) => {
				applied.push(value);
			},
		);

		const firstRun = latest.run();
		const secondRun = latest.run();
		second.resolve("fresh");
		await secondRun;
		first.resolve("stale");
		await firstRun;

		expect(applied).toEqual(["fresh"]);
	});

	test("a cancelled read never applies its answer", async () => {
		const pending = deferred<string>();
		const applied: string[] = [];
		const latest = createLatestRead(
			() => pending.promise,
			(value) => {
				applied.push(value);
			},
		);

		const running = latest.run();
		latest.cancel();
		pending.resolve("late");
		await running;

		expect(applied).toEqual([]);
	});
});
