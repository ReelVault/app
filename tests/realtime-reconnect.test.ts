import { describe, expect, test } from "bun:test";

import { initialReconnectState, reconnectClosed, reconnectOpened, type ReconnectState } from "@/common/features/realtime/reconnect";

describe("reconnect backoff", () => {
	test("delays grow exponentially and cap at 30 seconds when the socket never opens", () => {
		let state: ReconnectState = initialReconnectState;
		const delays: number[] = [];

		for (let now = 0; now < 50_000; now += 1_000) {
			const closed = reconnectClosed(state, now);
			state = closed.state;
			delays.push(closed.delayMs);
		}

		expect(delays.slice(0, 7)).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]);
	});

	test("a socket that opens and dies before 5 seconds keeps backing off instead of staying at 1 second", () => {
		let state: ReconnectState = initialReconnectState;
		const delays: number[] = [];

		for (let openedAt = 0; openedAt < 10_000; openedAt += 2_000) {
			state = reconnectOpened(state, openedAt);
			const closed = reconnectClosed(state, openedAt + 1_000);
			state = closed.state;
			delays.push(closed.delayMs);
		}

		expect(delays).toEqual([1_000, 2_000, 4_000, 8_000, 16_000]);
	});

	test("opening a socket does not reset the attempt count on its own", () => {
		const afterFailure = reconnectClosed(initialReconnectState, 0).state;
		const reopened = reconnectOpened(afterFailure, 1_000);

		expect(reopened.attempts).toBe(1);
		expect(reconnectClosed(reopened, 2_000).delayMs).toBe(2_000);
	});

	test("a connection that stayed open at least 5 seconds resets the backoff on close", () => {
		let state = reconnectClosed(initialReconnectState, 0).state;
		state = reconnectClosed(state, 1_000).state;
		state = reconnectOpened(state, 10_000);

		expect(reconnectClosed(state, 15_000).delayMs).toBe(1_000);
		expect(reconnectClosed(state, 25_000).delayMs).toBe(1_000);
	});

	test("a connection that stayed open just under 5 seconds does not reset the backoff", () => {
		let state = reconnectClosed(initialReconnectState, 0).state;
		state = reconnectOpened(state, 10_000);

		expect(reconnectClosed(state, 14_999).delayMs).toBe(2_000);
	});
});
