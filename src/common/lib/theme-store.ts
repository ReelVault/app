import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { localKvStateStorage } from "@/common/api/local-kv";
import type { ThemePreference } from "@/common/lib/theme";

interface ThemeStoreState {
	preference: ThemePreference;
	profileId: string | undefined;
	setPreference: (preference: ThemePreference, profileId: string) => void;
	clearPreference: () => void;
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
			name: "theme-preference",
			storage: createJSONStorage(() => localKvStateStorage),
			skipHydration: true,
		},
	),
);
