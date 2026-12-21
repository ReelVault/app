import { describe, expect, test } from "bun:test";

import { createSeekToastStore } from "../src/platforms/tv/screens/player/seek-toast-store";

function wait(ms: number): Promise<void> {
	return new Promise<void>((resolve) => {
		setTimeout(() => resolve(undefined), ms);
	});
}

describe("createSeekToastStore", () => {
	test("show updates the snapshot and notifies subscribers", () => {
		const store = createSeekToastStore();
		let notifications = 0;
		const unsubscribe = store.subscribe(() => {
			notifications += 1;
		});

		store.show({ label: "Seek forward", time: "1:00" });

		expect(store.getSnapshot()).toEqual({ label: "Seek forward", time: "1:00" });
		expect(notifications).toBe(1);

		unsubscribe();
		store.dispose();
	});

	test("snapshot clears after the ttl", async () => {
		const store = createSeekToastStore(10);
		let notifications = 0;
		store.subscribe(() => {
			notifications += 1;
		});

		store.show({ label: "Seek back", time: "0:30" });
		expect(store.getSnapshot()).toEqual({ label: "Seek back", time: "0:30" });

		await wait(30);

		expect(store.getSnapshot()).toBeNull();
		expect(notifications).toBe(2);

		store.dispose();
	});

	test("dispose clears the pending timer so no notification fires afterwards", async () => {
		const store = createSeekToastStore(10);
		let notifications = 0;
		store.subscribe(() => {
			notifications += 1;
		});

		store.show({ label: "Seek forward", time: "1:00" });
		expect(notifications).toBe(1);

		store.dispose();
		await wait(30);

		expect(notifications).toBe(1);
		expect(store.getSnapshot()).toEqual({ label: "Seek forward", time: "1:00" });
	});
});
