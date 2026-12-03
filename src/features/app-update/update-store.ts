import { create } from "zustand";
import type { UpdateFailure } from "./errors";
import type { AppRelease } from "./release";

export type UpdatePhase =
	| { status: "idle" }
	| { status: "available"; release: AppRelease }
	| { status: "downloading"; release: AppRelease; bytesWritten: number; totalBytes: number }
	| { status: "verifying"; release: AppRelease; totalBytes: number }
	| { status: "ready"; release: AppRelease; fileUri: string; size: number }
	| { status: "installing"; release: AppRelease; fileUri: string; size: number }
	| { status: "error"; release: AppRelease | undefined; failure: UpdateFailure };

interface UpdateStore {
	phase: UpdatePhase;
	setPhase: (phase: UpdatePhase) => void;
}

export const useUpdateStore = create<UpdateStore>((set) => ({
	phase: { status: "idle" },
	setPhase: (phase) => set({ phase }),
}));
