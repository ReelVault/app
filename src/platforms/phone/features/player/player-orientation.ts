import { getOrientationLockAsync, lockAsync, OrientationLock, unlockAsync } from "expo-screen-orientation";

import { noop } from "@/common/lib/noop";

/** Reads the lock active before playback so the player can restore it instead of forcing portrait. */
export async function currentPlayerOrientation(): Promise<OrientationLock | undefined> {
	try {
		return await getOrientationLockAsync();
	} catch {
		return undefined;
	}
}

export async function lockPlayerLandscape(): Promise<boolean> {
	try {
		await lockAsync(OrientationLock.LANDSCAPE);
		return true;
	} catch {
		return false;
	}
}

export async function restorePlayerOrientation(previous: OrientationLock | undefined): Promise<void> {
	try {
		if (previous === undefined || previous === OrientationLock.DEFAULT) await unlockAsync();
		else await lockAsync(previous);
	} catch {
		noop();
	}
}
