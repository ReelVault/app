import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { localKvStateStorage } from "@/common/api/local-kv";
import type { ThemePreference } from "@/common/lib/theme";

interface ThemeStoreState {
	preference: ThemePreference;
	setPreference: (preference: ThemePreference) => void;
}

export const themeStore = createStore<ThemeStoreState>()(
	persist(
		(set) => ({
			preference: "system",
			setPreference: (preference) => set({ preference }),
		}),
		{
			name: "theme-preference",
			storage: createJSONStorage(() => localKvStateStorage),
			skipHydration: true,
		},
	),
);
