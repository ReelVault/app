import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";

import { localKvStateStorage } from "@/common/api/local-kv";
import { STORAGE_KEYS } from "@/common/api/storage-keys";
import type { ThemePreference } from "@/common/lib/theme";

interface ThemeStoreState {
	preference: ThemePreference;
	profileId: string | undefined;
	setPreference: (preference: ThemePreference, profileId: string) => void;
	clearPreference: () => void;
}

function isThemePreference(value: unknown): value is ThemePreference {
	return value === "system" || value === "light" || value === "dark";
}

/** v0 -> v1: keep a known preference, default anything else to "system". */
export function migrateThemePreferenceState(persistedState: unknown): { preference: ThemePreference; profileId: string | undefined } {
	if (typeof persistedState !== "object" || persistedState === null || !("preference" in persistedState)) {
		return { preference: "system", profileId: undefined };
	}
	const preference: unknown = persistedState.preference;
	return { preference: isThemePreference(preference) ? preference : "system", profileId: undefined };
}

/** Boot mirror of the active profile's server theme preference, scoped to that profile. The server preference owns the theme once a session is ready. */
export const themeStore = createStore<ThemeStoreState>()(
	persist(
		(set) => ({
			preference: "system",
			profileId: undefined,
			setPreference: (preference, profileId) => set({ preference, profileId }),
			clearPreference: () => set({ preference: "system", profileId: undefined }),
		}),
		{
			name: STORAGE_KEYS.themePreference,
			storage: createJSONStorage(() => localKvStateStorage),
			partialize: ({ preference, profileId }) => ({ preference, profileId }),
			version: 1,
			migrate: migrateThemePreferenceState,
			skipHydration: true,
		},
	),
);
