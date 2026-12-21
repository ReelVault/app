import { lockAsync, OrientationLock, unlockAsync } from "expo-screen-orientation";
import { useEffect } from "react";
import { useWindowDimensions } from "react-native";

import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { isTabletWindow } from "@/platforms/phone/ui/responsive";

/**
 * Phones keep the portrait layout; tablets are unlocked so wide grids work in landscape.
 * The player's own landscape lock still overrides this temporarily and restores it on exit.
 */
export async function applyDeviceOrientationPolicy(tablet: boolean): Promise<void> {
	try {
		if (tablet) await unlockAsync();
		else await lockAsync(OrientationLock.PORTRAIT_UP);
	} catch {
		noop();
	}
}

export function useDeviceOrientationPolicy(): void {
	const { width, height } = useWindowDimensions();
	const tablet = isTabletWindow(width, height);
	useEffect(() => {
		detach(applyDeviceOrientationPolicy(tablet));
	}, [tablet]);
}
