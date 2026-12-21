import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { localKvStateStorage } from "@/common/api/local-kv";
import { STORAGE_KEYS } from "@/common/api/storage-keys";

export interface DeviceNotificationSettings {
	updates: boolean;
	library: boolean;
	system: boolean;
	security: boolean;
	backgroundChecks: boolean;
	setSetting: (key: DeviceNotificationSettingKey, value: boolean) => void;
}

export type DeviceNotificationSettingKey = "updates" | "library" | "system" | "security" | "backgroundChecks";

type PersistedDeviceNotificationSettings = Omit<DeviceNotificationSettings, "setSetting">;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toggleOrOn(value: unknown): boolean {
	return typeof value === "boolean" ? value : true;
}

/** v0 -> v1: keep boolean toggles as stored, default anything else to on. */
export function migrateDeviceNotificationSettingsState(persistedState: unknown): PersistedDeviceNotificationSettings {
	const source = isRecord(persistedState) ? persistedState : {};
	return {
		updates: toggleOrOn(source.updates),
		library: toggleOrOn(source.library),
		system: toggleOrOn(source.system),
		security: toggleOrOn(source.security),
		backgroundChecks: toggleOrOn(source.backgroundChecks),
	};
}

export const useDeviceNotificationSettings = create<DeviceNotificationSettings>()(
	persist(
		(set) => ({
			updates: true,
			library: true,
			system: true,
			security: true,
			backgroundChecks: true,
			setSetting: (key, value) => set({ [key]: value }),
		}),
		{
			name: STORAGE_KEYS.deviceNotificationSettings,
			storage: createJSONStorage(() => localKvStateStorage),
			partialize: ({ setSetting: _setSetting, ...settings }) => settings,
			version: 1,
			migrate: migrateDeviceNotificationSettingsState,
		},
	),
);

export async function ensureNotificationSettingsLoaded(): Promise<void> {
	if (!useDeviceNotificationSettings.persist.hasHydrated()) await useDeviceNotificationSettings.persist.rehydrate();
}
