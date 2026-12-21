import { describe, expect, test } from "bun:test";

import { createDeliveredKeys, type DeliveredKeyStore } from "@/platforms/phone/features/notifications/device/delivered-keys";

const KEYS_KEY = "device-notification.delivered-keys";
const LEGACY_PREFIX = "device-notification.delivered.";

/** Every operation yields, so unsynchronized callers would interleave their reads and writes. */
class YieldingStore implements DeliveredKeyStore {
	readonly entries = new Map<string, string>();

	private tick(): Promise<void> {
		return new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});
	}

	async get(key: string): Promise<string | undefined> {
		await this.tick();
		return this.entries.get(key);
	}

	async set(key: string, value: string): Promise<void> {
		await this.tick();
		this.entries.set(key, value);
	}

	async remove(key: string): Promise<void> {
		await this.tick();
		this.entries.delete(key);
	}

	ring(): string[] {
		const raw = this.entries.get(KEYS_KEY);
		if (raw === undefined) return [];
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
	}
}

function deliveredKeys(store: YieldingStore, limit = 200) {
	return createDeliveredKeys(store, { keysKey: KEYS_KEY, legacyPrefix: LEGACY_PREFIX, limit });
}

describe("delivered keys", () => {
	test("parallel presentations of the same key present exactly once", async () => {
		const store = new YieldingStore();
		const keys = deliveredKeys(store);
		let presentations = 0;
		const present = (): Promise<void> => {
			presentations += 1;
			return Promise.resolve();
		};

		const results = await Promise.all([keys.presentOnce("update:1", present), keys.presentOnce("update:1", present)]);

		expect(results).toEqual([true, false]);
		expect(presentations).toBe(1);
		expect(store.ring()).toEqual(["update:1"]);
	});

	test("parallel presentations of different keys keep both keys", async () => {
		const store = new YieldingStore();
		const keys = deliveredKeys(store);
		let presentations = 0;
		const present = (): Promise<void> => {
			presentations += 1;
			return Promise.resolve();
		};

		const results = await Promise.all([keys.presentOnce("a", present), keys.presentOnce("b", present)]);

		expect(results).toEqual([true, true]);
		expect(presentations).toBe(2);
		expect(store.ring()).toEqual(["a", "b"]);
	});

	test("a legacy delivered key migrates into the ring and suppresses the presentation", async () => {
		const store = new YieldingStore();
		store.entries.set(`${LEGACY_PREFIX}library:1`, "1");
		const keys = deliveredKeys(store);
		let presentations = 0;

		const presented = await keys.presentOnce("library:1", () => {
			presentations += 1;
			return Promise.resolve();
		});

		expect(presented).toBe(false);
		expect(presentations).toBe(0);
		expect(store.ring()).toEqual(["library:1"]);
		expect(store.entries.has(`${LEGACY_PREFIX}library:1`)).toBe(false);
	});

	test("the ring is capped and drops the oldest keys", async () => {
		const store = new YieldingStore();
		const seeded = Array.from({ length: 200 }, (_, index) => `k${index}`);
		store.entries.set(KEYS_KEY, JSON.stringify(seeded));
		const keys = deliveredKeys(store);

		expect(await keys.presentOnce("new", () => Promise.resolve())).toBe(true);

		const ring = store.ring();
		expect(ring).toHaveLength(200);
		expect(ring[0]).toBe("k1");
		expect(ring.at(-1)).toBe("new");
	});

	test("a failed presentation is not marked and may be retried", async () => {
		const store = new YieldingStore();
		const keys = deliveredKeys(store);
		let attempts = 0;
		const flaky = (): Promise<void> => {
			attempts += 1;
			if (attempts === 1) throw new Error("schedule failed");
			return Promise.resolve();
		};

		await expect(keys.presentOnce("update:2", flaky)).rejects.toThrow("schedule failed");
		expect(store.ring()).toEqual([]);

		expect(await keys.presentOnce("update:2", flaky)).toBe(true);
		expect(attempts).toBe(2);
		expect(store.ring()).toEqual(["update:2"]);
	});

	test("a key presented earlier is not presented again", async () => {
		const store = new YieldingStore();
		const keys = deliveredKeys(store);
		let presentations = 0;
		const present = (): Promise<void> => {
			presentations += 1;
			return Promise.resolve();
		};

		expect(await keys.presentOnce("update:3", present)).toBe(true);
		expect(await keys.presentOnce("update:3", present)).toBe(false);
		expect(presentations).toBe(1);
	});
});
