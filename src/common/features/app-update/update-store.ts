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
	dismissedVersion: string | undefined;
	dismissedLoaded: boolean;
	setDismissedVersion: (version: string | undefined) => void;
}

export const useUpdateStore = create<UpdateStore>((set) => ({
	phase: { status: "idle" },
	setPhase: (phase) => set({ phase }),
	dismissedVersion: undefined,
	dismissedLoaded: false,
	setDismissedVersion: (dismissedVersion) => set({ dismissedVersion, dismissedLoaded: true }),
}));

/** The update to offer, or undefined while the dismissed version is unread or matches it. */
export function selectAvailableUpdate<T extends { version: string }>(
	targetRelease: T | undefined,
	dismissedVersion: string | undefined,
	dismissedLoaded: boolean,
): T | undefined {
	return dismissedLoaded && targetRelease !== undefined && targetRelease.version !== dismissedVersion ? targetRelease : undefined;
}
