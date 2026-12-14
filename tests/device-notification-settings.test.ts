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

const { migrateDeviceNotificationSettingsState } = await import("@/platforms/phone/features/notifications/device/settings");

describe("migrateDeviceNotificationSettingsState", () => {
	test("keeps boolean toggles from the unversioned v0 state", () => {
		expect(
			migrateDeviceNotificationSettingsState({ updates: false, library: true, system: false, security: true, backgroundChecks: false }),
		).toEqual({ updates: false, library: true, system: false, security: true, backgroundChecks: false });
	});

	test("defaults non-boolean or missing toggles to on", () => {
		expect(migrateDeviceNotificationSettingsState({ updates: "off", library: 0, system: null })).toEqual({
			updates: true,
			library: true,
			system: true,
			security: true,
			backgroundChecks: true,
		});
		expect(migrateDeviceNotificationSettingsState(undefined)).toEqual({
			updates: true,
			library: true,
			system: true,
			security: true,
			backgroundChecks: true,
		});
	});
});
