import { openURL } from "expo-linking";
import { Share, type ShareContent } from "react-native";
import { t } from "@/common/i18n/messages";
import { showToast } from "@/common/lib/toast-store";

/** Opens an external URL and says so when the device has nowhere to open it. */
export async function openExternalUrl(url: string): Promise<void> {
	try {
		await openURL(url);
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
