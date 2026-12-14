import { describe, expect, mock, test } from "bun:test";

const kvEntries = new Map<string, string>();

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => ({
		getString: (key: string) => kvEntries.get(key),
		set: (key: string, value: string) => {
			kvEntries.set(key, value);
		},
		remove: (key: string) => {
			kvEntries.delete(key);
		},
		getAllKeys: () => [...kvEntries.keys()],
	}),
}));

const { migrateThemePreferenceState } = await import("@/common/lib/theme-store");

describe("migrateThemePreferenceState", () => {
	test("keeps a known preference from the unversioned v0 state", () => {
		expect(migrateThemePreferenceState({ preference: "dark" })).toEqual({ preference: "dark" });
		expect(migrateThemePreferenceState({ preference: "light" })).toEqual({ preference: "light" });
		expect(migrateThemePreferenceState({ preference: "system" })).toEqual({ preference: "system" });
	});

	test("defaults an unknown or missing preference to system", () => {
		expect(migrateThemePreferenceState({ preference: "sepia" })).toEqual({ preference: "system" });
		expect(migrateThemePreferenceState({ preference: 42 })).toEqual({ preference: "system" });
		expect(migrateThemePreferenceState({})).toEqual({ preference: "system" });
		expect(migrateThemePreferenceState(undefined)).toEqual({ preference: "system" });
	});
});
