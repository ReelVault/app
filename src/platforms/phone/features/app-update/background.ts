import { BackgroundTaskResult, registerTaskAsync, unregisterTaskAsync } from "expo-background-task";
import { defineTask, isTaskDefined, isTaskRegisteredAsync } from "expo-task-manager";
import { useEffect } from "react";
import { Platform } from "react-native";

import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { DISMISSED_UPDATE_KEY, UPDATE_BACKGROUND_INTERVAL_MINUTES, UPDATE_BACKGROUND_TASK } from "@/common/features/app-update/constants";
import { installedAppVersion } from "@/common/features/app-update/installed-version";
import { APP_PLATFORM } from "@/common/features/app-update/platform";
import { fetchLatestRelease, isUpdateAvailable, toAppRelease } from "@/common/features/app-update/release";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { getNotificationPermissionStatus, notifyUpdateAvailable } from "@/platforms/phone/features/notifications/device/notifications";
import { ensureNotificationSettingsLoaded, useDeviceNotificationSettings } from "@/platforms/phone/features/notifications/device/settings";

const localStore = new LocalKvPersistentStore();

async function checkForUpdateInBackground(): Promise<BackgroundTaskResult> {
	try {
		await ensureNotificationSettingsLoaded();
		const settings = useDeviceNotificationSettings.getState();
		if (!(settings.backgroundChecks && settings.updates)) return BackgroundTaskResult.Success;
		if ((await getNotificationPermissionStatus()) !== "granted") return BackgroundTaskResult.Success;
		const release = toAppRelease(await fetchLatestRelease(), APP_PLATFORM);
		if (release === null || !isUpdateAvailable(release, installedAppVersion())) return BackgroundTaskResult.Success;
		// The dismissed version is compared against the fetched release, so this read cannot move before the fetch.
		if ((await localStore.get(DISMISSED_UPDATE_KEY)) === release.version) return BackgroundTaskResult.Success;
		await notifyUpdateAvailable(release.version);
		return BackgroundTaskResult.Success;
	} catch {
		return BackgroundTaskResult.Failed;
	}
}

if (!isTvBuild && Platform.OS === "android" && !isTaskDefined(UPDATE_BACKGROUND_TASK)) {
	defineTask(UPDATE_BACKGROUND_TASK, checkForUpdateInBackground);
}

async function syncBackgroundCheck(enabled: boolean): Promise<void> {
	if (isTvBuild || Platform.OS !== "android") return;
	const registered = await isTaskRegisteredAsync(UPDATE_BACKGROUND_TASK);
	if (enabled && !registered) {
		await registerTaskAsync(UPDATE_BACKGROUND_TASK, { minimumInterval: UPDATE_BACKGROUND_INTERVAL_MINUTES });
		return;
	}
	if (!enabled && registered) await unregisterTaskAsync(UPDATE_BACKGROUND_TASK);
}

export function useUpdateBackgroundCheck(): void {
	const enabled = useDeviceNotificationSettings((state) => state.backgroundChecks && state.updates);
	useEffect(() => {
		detach(syncBackgroundCheck(enabled));
	}, [enabled]);
}
