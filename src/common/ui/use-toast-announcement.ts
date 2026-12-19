import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";

interface AnnounceableToast {
	message: string;
}

/**
 * Announces each new toast through the accessibility service on every platform:
 * Android's live region mounts together with the toast, so TalkBack may miss it
 * unless the message is announced explicitly as well.
 */
export function useToastAnnouncement(toast: AnnounceableToast | undefined): void {
	useEffect(() => {
		if (toast === undefined) return;
		AccessibilityInfo.announceForAccessibility(toast.message);
	}, [toast]);
}
