import { describe, expect, mock, test } from "bun:test";

const kvEntries = new Map<string, string>();
let failing = false;

function failWhenBroken(): void {
	if (failing) throw new Error("MMKV unavailable");
}

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => ({
		getString: (key: string) => {
			failWhenBroken();
			return kvEntries.get(key);
		},
		set: (key: string, value: string) => {
			failWhenBroken();
			kvEntries.set(key, value);
		},
		remove: (key: string) => {
			failWhenBroken();
			kvEntries.delete(key);
		},
		getAllKeys: () => [...kvEntries.keys()],
		clearAll: () => {
			failWhenBroken();
			kvEntries.clear();
		},
	}),
}));

const { LocalKvPersistentStore } = await import("@/common/api/local-kv");

describe("LocalKvPersistentStore", () => {
	test("round-trips values through MMKV", async () => {
		const store = new LocalKvPersistentStore();

		await store.set("key", "value");
		expect(await store.get("key")).toBe("value");

		await store.remove("key");
		expect(await store.get("key")).toBeUndefined();
	});

	test("rejects instead of throwing synchronously when MMKV fails", async () => {
		const store = new LocalKvPersistentStore();
		failing = true;
		try {
			await expect(store.get("key")).rejects.toThrow("MMKV unavailable");
			await expect(store.set("key", "value")).rejects.toThrow("MMKV unavailable");
			await expect(store.remove("key")).rejects.toThrow("MMKV unavailable");
		} finally {
			failing = false;
		}
	});
});
