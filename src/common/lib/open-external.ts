import { openURL } from "expo-linking";
import { Share, type ShareContent } from "react-native";

import { t } from "@/common/i18n/messages";
import { safeExternalUrl } from "@/common/lib/external-url";
import { showToast } from "@/common/lib/toast-store";

/** Opens an HTTPS URL and says so when the URL is unsafe or the device has nowhere to open it. */
export async function openExternalUrl(url: string): Promise<void> {
	const safeUrl = safeExternalUrl(url);
	if (safeUrl === undefined) {
		showToast(t().errorGeneric(), "error");
		return;
	}
	try {
		await openURL(safeUrl);
	} catch {
		showToast(t().errorGeneric(), "error");
	}
}

/** Shares content externally and says so when sharing fails. */
export async function shareExternal(content: ShareContent): Promise<void> {
	try {
		await Share.share(content);
	} catch {
		showToast(t().errorGeneric(), "error");
	}
}
