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

const { migrateThemePreferenceState, themeStore } = await import("@/common/lib/theme-store");
const { STORAGE_KEYS } = await import("@/common/api/storage-keys");

describe("migrateThemePreferenceState", () => {
	test("keeps a known preference from the unversioned v0 state", () => {
		expect(migrateThemePreferenceState({ preference: "dark" })).toEqual({ preference: "dark", profileId: undefined });
		expect(migrateThemePreferenceState({ preference: "light" })).toEqual({ preference: "light", profileId: undefined });
		expect(migrateThemePreferenceState({ preference: "system" })).toEqual({ preference: "system", profileId: undefined });
	});

	test("defaults an unknown or missing preference to system", () => {
		expect(migrateThemePreferenceState({ preference: "sepia" })).toEqual({ preference: "system", profileId: undefined });
		expect(migrateThemePreferenceState({ preference: 42 })).toEqual({ preference: "system", profileId: undefined });
		expect(migrateThemePreferenceState({})).toEqual({ preference: "system", profileId: undefined });
		expect(migrateThemePreferenceState(undefined)).toEqual({ preference: "system", profileId: undefined });
	});
});

describe("themeStore persistence", () => {
	test("persists the profile the mirror belongs to and restores it for the boot mirror", async () => {
		kvEntries.clear();
		themeStore.getState().setPreference("dark", "profile-a");
		const persisted = kvEntries.get(STORAGE_KEYS.themePreference);
		expect(persisted).toBeDefined();
		expect(JSON.parse(persisted ?? "")).toEqual({ state: { preference: "dark", profileId: "profile-a" }, version: 1 });

		// Simulate a cold start from the stored payload with default in-memory state.
		themeStore.setState({ preference: "system", profileId: undefined });
		const storedPayload = persisted ?? "";
		kvEntries.set(STORAGE_KEYS.themePreference, storedPayload);
		await themeStore.persist.rehydrate();

		expect(themeStore.getState().preference).toBe("dark");
		expect(themeStore.getState().profileId).toBe("profile-a");
	});
});
