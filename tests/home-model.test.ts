import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-secure-store", () => ({
	WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
	getItemAsync: () => Promise.resolve(null),
	setItemAsync: () => Promise.resolve(),
	deleteItemAsync: () => Promise.resolve(),
}));

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => {
		const entries = new Map<string, string>();
		return {
			getString: (key: string) => entries.get(key),
			set: (key: string, value: string) => {
				entries.set(key, value);
			},
			remove: (key: string) => {
				entries.delete(key);
			},
			getAllKeys: () => [...entries.keys()],
		};
	},
}));

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

await mock.module("expo-constants", () => ({
	default: { expoConfig: { extra: {} } },
}));

const { anyHomeShelfFailed, metadataActionsQuery } = await import("@/common/features/home/home-model");

describe("anyHomeShelfFailed", () => {
	test("no failed shelf is healthy", () => {
		expect(anyHomeShelfFailed([false, false, false])).toBe(false);
		expect(anyHomeShelfFailed([])).toBe(false);
	});

	test("any single failed shelf fails the aggregate, wherever it sits", () => {
		expect(anyHomeShelfFailed([true, false, false])).toBe(true);
		expect(anyHomeShelfFailed([false, true, false])).toBe(true);
		expect(anyHomeShelfFailed([false, false, true])).toBe(true);
	});
});

describe("metadataActionsQuery", () => {
	test("projects the title core to its id and asks only for the actions fragment", () => {
		expect(metadataActionsQuery()).toEqual({ fields: "id", include: ["actions"] });
	});
});
