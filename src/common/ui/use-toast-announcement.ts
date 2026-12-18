import { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";

interface AnnounceableToast {
	id: number;
	message: string;
}

/**
 * Android announces the toast through its live region; iOS has no live
 * region, so VoiceOver needs the explicit announcement once per new toast.
 */
export function useToastAnnouncement(toast: AnnounceableToast | undefined): void {
	useEffect(() => {
		if (toast === undefined || Platform.OS !== "ios") return;
		AccessibilityInfo.announceForAccessibility(toast.message);
	}, [toast]);
}
