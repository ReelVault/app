import type { File } from "expo-file-system";
import { startActivityAsync } from "expo-intent-launcher";
import { Platform } from "react-native";

import { UpdateError } from "./errors";

const INSTALL_ACTION = "android.intent.action.VIEW";
const APK_MIME_TYPE = "application/vnd.android.package-archive";
const READ_URI_FLAG = 0x00000001;

export async function installApkAsync(file: File): Promise<void> {
	if (Platform.OS !== "android") throw new UpdateError("unsupported", "APK installation is only available on Android");
	try {
		await startActivityAsync(INSTALL_ACTION, {
			data: file.contentUri,
			type: APK_MIME_TYPE,
			flags: READ_URI_FLAG,
		});
	} catch (error) {
		throw new UpdateError("install", error instanceof Error ? error.message : "Could not open the installer");
	}
}
