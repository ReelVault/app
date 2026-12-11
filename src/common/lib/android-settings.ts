import Constants from "expo-constants";
import { startActivityAsync } from "expo-intent-launcher";
import { Linking, Platform } from "react-native";

const APP_NOTIFICATION_SETTINGS_ACTION = "android.settings.APP_NOTIFICATION_SETTINGS";
const UNKNOWN_SOURCES_ACTION = "android.settings.MANAGE_UNKNOWN_APP_SOURCES";

function androidPackage(): string {
	return Constants.expoConfig?.android?.package ?? "app.reelvault.mobile";
}

export async function openInstallSettingsAsync(): Promise<void> {
	if (Platform.OS !== "android") {
		await Linking.openSettings();
		return;
	}
	try {
		await startActivityAsync(UNKNOWN_SOURCES_ACTION, { data: `package:${androidPackage()}` });
	} catch {
		await Linking.openSettings();
	}
}

export async function openNotificationSettingsAsync(): Promise<void> {
	if (Platform.OS !== "android") {
		await Linking.openSettings();
		return;
	}
	try {
		await startActivityAsync(APP_NOTIFICATION_SETTINGS_ACTION, {
			extra: { "android.provider.extra.APP_PACKAGE": androidPackage() },
		});
	} catch {
		await Linking.openSettings();
	}
}
