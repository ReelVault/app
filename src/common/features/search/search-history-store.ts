import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { localKvStateStorage } from "@/common/api/local-kv";
import { STORAGE_KEYS } from "@/common/api/storage-keys";
import { useSessionStore } from "@/common/features/session/session-store";

import { addSearchQuery, migrateSearchHistoryState, removeSearchQuery } from "./search-history";

interface SearchHistoryState {
	/** Recent queries per profile id, newest first. Kept on this device only. */
	byProfile: Record<string, string[]>;
	add: (profileId: string, query: string) => void;
	remove: (profileId: string, query: string) => void;
	clear: (profileId: string) => void;
}

const useSearchHistoryStore = create<SearchHistoryState>()(
	persist(
		(set) => ({
			byProfile: {},
			add: (profileId, query) =>
				set((state) => ({ byProfile: { ...state.byProfile, [profileId]: addSearchQuery(state.byProfile[profileId] ?? [], query) } })),
			remove: (profileId, query) =>
				set((state) => ({ byProfile: { ...state.byProfile, [profileId]: removeSearchQuery(state.byProfile[profileId] ?? [], query) } })),
			clear: (profileId) =>
				set((state) => {
					const { [profileId]: _removed, ...rest } = state.byProfile;

					return { byProfile: rest };
				}),
		}),
		{
			name: STORAGE_KEYS.searchHistory,
			storage: createJSONStorage(() => localKvStateStorage),
			partialize: ({ byProfile }) => ({ byProfile }),
			version: 1,
			migrate: migrateSearchHistoryState,
		},
	),
);

const NO_HISTORY: string[] = [];

/** Search history of the active profile; every call is a no-op until a profile is selected. */
export function useSearchHistory(): { history: string[]; add: (query: string) => void; clear: () => void } {
	const profileId = useSessionStore((state) => state.activeProfile?.id);
	const history = useSearchHistoryStore((state) => (profileId === undefined ? NO_HISTORY : (state.byProfile[profileId] ?? NO_HISTORY)));
	const addEntry = useSearchHistoryStore((state) => state.add);
	const clearEntries = useSearchHistoryStore((state) => state.clear);

	return {
		history,
		add: (query) => {
			if (profileId !== undefined) addEntry(profileId, query);
		},
		clear: () => {
			if (profileId !== undefined) clearEntries(profileId);
		},
	};
}
