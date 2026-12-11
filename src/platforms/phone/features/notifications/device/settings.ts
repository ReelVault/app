import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { localKvStateStorage } from "@/common/api/local-kv";

export interface DeviceNotificationSettings {
	updates: boolean;
	library: boolean;
	system: boolean;
	security: boolean;
	backgroundChecks: boolean;
	setSetting: (key: DeviceNotificationSettingKey, value: boolean) => void;
}

export type DeviceNotificationSettingKey = "updates" | "library" | "system" | "security" | "backgroundChecks";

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
			name: "device-notification-settings",
			storage: createJSONStorage(() => localKvStateStorage),
			partialize: ({ setSetting: _setSetting, ...settings }) => settings,
		},
	),
);

export async function ensureNotificationSettingsLoaded(): Promise<void> {
	if (!useDeviceNotificationSettings.persist.hasHydrated()) await useDeviceNotificationSettings.persist.rehydrate();
}
