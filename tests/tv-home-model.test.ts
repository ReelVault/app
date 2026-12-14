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

const { heroWatchlistAction } = await import("@/platforms/tv/screens/home/tv-home-model");

describe("heroWatchlistAction", () => {
	test("a failed state read offers a retry instead of a disabled pill", () => {
		expect(heroWatchlistAction({ queryFailed: true, hasState: false, togglePending: false })).toBe("retry");
	});

	test("a failed state read offers a retry even with stale state on screen", () => {
		expect(heroWatchlistAction({ queryFailed: true, hasState: true, togglePending: false })).toBe("retry");
	});

	test("a failed state read offers a retry even while a toggle is pending", () => {
		expect(heroWatchlistAction({ queryFailed: true, hasState: false, togglePending: true })).toBe("retry");
	});

	test("a still-loading state keeps the pill disabled", () => {
		expect(heroWatchlistAction({ queryFailed: false, hasState: false, togglePending: false })).toBe("disabled");
	});

	test("a pending toggle keeps the pill disabled", () => {
		expect(heroWatchlistAction({ queryFailed: false, hasState: true, togglePending: true })).toBe("disabled");
	});

	test("a loaded state offers the toggle", () => {
		expect(heroWatchlistAction({ queryFailed: false, hasState: true, togglePending: false })).toBe("toggle");
	});
});
