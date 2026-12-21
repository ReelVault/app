import { describe, expect, test } from "bun:test";

import { createSeekCommandQueue, drainSeekQueue, type SeekQueueState } from "../src/common/features/player/seek-queue";
import { noop } from "../src/common/lib/noop";

interface Deferred {
	promise: Promise<void>;
	resolve: () => void;
}

function createDeferred(): Deferred {
	let resolveDeferred: () => void = noop;
	const promise = new Promise<void>((resolve) => {
		resolveDeferred = () => resolve(undefined);
	});
	return { promise, resolve: () => resolveDeferred() };
}

describe("drainSeekQueue", () => {
	test("targets pushed while a seek is in flight collapse to the latest one", async () => {
		const state: SeekQueueState = { inFlight: false, pending: 10 };
		const gate = createDeferred();
		const ran: number[] = [];
		const drain = drainSeekQueue(state, async (target) => {
			ran.push(target);
			await gate.promise;
		});

		state.pending = 20;
		state.pending = 30;
		gate.resolve();
		await drain;

		expect(ran).toEqual([10, 30]);
		expect(state.pending).toBeNull();
		expect(state.inFlight).toBe(false);
	});

	test("every pushed target is eventually run when pushes are sequential", async () => {
		const state: SeekQueueState = { inFlight: false, pending: null };
		const ran: number[] = [];
		const run = (target: number): Promise<void> => {
			ran.push(target);
			return Promise.resolve();
		};

		state.pending = 1;
		await drainSeekQueue(state, run);
		expect(state.inFlight).toBe(false);

		state.pending = 2;
		await drainSeekQueue(state, run);

		state.pending = 3;
		await drainSeekQueue(state, run);

		expect(ran).toEqual([1, 2, 3]);
		expect(state.pending).toBeNull();
		expect(state.inFlight).toBe(false);
	});

	test("inFlight returns to false after the drain completes even if run throws", async () => {
		const state: SeekQueueState = { inFlight: false, pending: 42 };

		await expect(drainSeekQueue(state, () => Promise.reject(new Error("seek failed")))).rejects.toThrow("seek failed");

		expect(state.pending).toBeNull();
		expect(state.inFlight).toBe(false);
	});
});

describe("createSeekCommandQueue", () => {
	test("enqueued seeks run one at a time, in order, each with its own target", async () => {
		const queue = createSeekCommandQueue();
		const gate = createDeferred();
		const order: string[] = [];

		const first = queue.enqueueSeek(10, async (target) => {
			order.push(`start:${target}`);
			await gate.promise;
			order.push(`end:${target}`);
			return target + 1;
		});
		const second = queue.enqueueSeek(20, (target) => {
			order.push(`start:${target}`);
			return Promise.resolve(target + 1);
		});

		await Promise.resolve();
		expect(order).toEqual(["start:10"]);

		gate.resolve();
		await expect(first).resolves.toBe(11);
		await expect(second).resolves.toBe(21);
		expect(order).toEqual(["start:10", "end:10", "start:20"]);
	});

	test("a rejected seek settles only its own caller and does not stall the queue", async () => {
		const queue = createSeekCommandQueue();
		const ran: number[] = [];

		const first = queue.enqueueSeek(10, (target) => {
			ran.push(target);
			return Promise.reject(new Error("seek failed"));
		});
		const second = queue.enqueueSeek(20, (target) => {
			ran.push(target);
			return Promise.resolve(target);
		});

		await expect(first).rejects.toThrow("seek failed");
		await expect(second).resolves.toBe(20);
		expect(ran).toEqual([10, 20]);
	});

	test("a seek enqueued while idle still runs", async () => {
		const queue = createSeekCommandQueue();
		await expect(queue.enqueueSeek(5, (target) => Promise.resolve(target * 2))).resolves.toBe(10);
		await expect(queue.enqueueSeek(7, (target) => Promise.resolve(target * 2))).resolves.toBe(14);
	});
});
