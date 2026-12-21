import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { localKvStateStorage } from "@/common/api/local-kv";

import { migratePushStatusState, type PushStatus } from "./push-status";

interface PushStatusState {
	status: PushStatus;
	setStatus: (status: PushStatus) => void;
}

export const usePushStatusStore = create<PushStatusState>()(
	persist(
		(set) => ({
			status: { kind: "idle" },
			setStatus: (status) => set({ status }),
		}),
		{
			name: "push-status",
			version: 1,
			storage: createJSONStorage(() => localKvStateStorage),
			partialize: ({ status }) => ({ status }),
			migrate: (persistedState) => migratePushStatusState(persistedState),
		},
	),
);

export async function ensurePushStatusLoaded(): Promise<void> {
	if (!usePushStatusStore.persist.hasHydrated()) await usePushStatusStore.persist.rehydrate();
}
