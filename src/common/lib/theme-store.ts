import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { localKvStateStorage } from "@/common/api/local-kv";
import { STORAGE_KEYS } from "@/common/api/storage-keys";
import type { ThemePreference } from "@/common/lib/theme";

interface ThemeStoreState {
	preference: ThemePreference;
	setPreference: (preference: ThemePreference) => void;
}

function isThemePreference(value: unknown): value is ThemePreference {
	return value === "system" || value === "light" || value === "dark";
}

/** v0 -> v1: keep a known preference, default anything else to "system". */
export function migrateThemePreferenceState(persistedState: unknown): { preference: ThemePreference } {
	if (typeof persistedState !== "object" || persistedState === null || !("preference" in persistedState)) {
		return { preference: "system" };
	}
	const preference: unknown = persistedState.preference;
	return { preference: isThemePreference(preference) ? preference : "system" };
}

export const themeStore = createStore<ThemeStoreState>()(
	persist(
		(set) => ({
			preference: "system",
			setPreference: (preference) => set({ preference }),
		}),
		{
			name: STORAGE_KEYS.themePreference,
			storage: createJSONStorage(() => localKvStateStorage),
			partialize: ({ preference }) => ({ preference }),
			version: 1,
			migrate: migrateThemePreferenceState,
			skipHydration: true,
		},
	),
);
