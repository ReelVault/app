import Constants from "expo-constants";
import { addPushTokenListener, getExpoPushTokenAsync } from "expo-notifications";
import { Platform } from "react-native";

import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { reelvault, sessionController } from "@/common/api/runtime";
import { installedAppVersion } from "@/common/features/app-update/installed-version";
import { requestNotificationPermission } from "@/platforms/phone/features/notifications/device/notifications";

import {
	parsePendingRemovals,
	parsePushRegistration,
	type PushPlatform,
	type PushRegistrationPorts,
	type PushTokenResult,
	serializePendingRemovals,
	serializePushRegistration,
} from "./push-registrar";

const REGISTRATION_KEY = "push.registration.v1";
const PENDING_REMOVALS_KEY = "push.pending-removals.v1";
const registrationStore = new LocalKvPersistentStore();

function platformOf(): PushPlatform | undefined {
	return Platform.OS === "android" || Platform.OS === "ios" ? Platform.OS : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

function projectIdFromExtra(extra: unknown): string | undefined {
	if (typeof extra !== "object" || extra === null || !("eas" in extra)) return undefined;
	const eas: unknown = extra.eas;
	if (typeof eas !== "object" || eas === null || !("projectId" in eas)) return undefined;
	return nonEmptyString(eas.projectId);
}

function expoProjectId(): string | undefined {
	const fromEasConfig = nonEmptyString(Constants.easConfig?.projectId);
	if (fromEasConfig !== undefined) return fromEasConfig;
	const extra: unknown = Constants.expoConfig?.extra;
	return projectIdFromExtra(extra);
}

async function fetchExpoToken(): Promise<PushTokenResult> {
	const projectId = expoProjectId();
	if (projectId === undefined) return { kind: "unsupported" };
	try {
		const token = await getExpoPushTokenAsync({ projectId });
		return { kind: "token", token: token.data };
	} catch {
		return { kind: "error" };
	}
}

export function createExpoPushPorts(): PushRegistrationPorts {
	return {
		platform: platformOf(),
		appVersion: installedAppVersion(),
		activeServerId: () => sessionController.activeServer()?.id,
		activeProfileId: () => sessionController.currentProfileId,
		loadRegistration: async () => parsePushRegistration(await registrationStore.get(REGISTRATION_KEY)),
		saveRegistration: (registration) => registrationStore.set(REGISTRATION_KEY, serializePushRegistration(registration)),
		clearRegistration: () => registrationStore.remove(REGISTRATION_KEY),
		loadPendingRemovals: async () => parsePendingRemovals(await registrationStore.get(PENDING_REMOVALS_KEY)),
		savePendingRemovals: (removals) =>
			removals.length === 0
				? registrationStore.remove(PENDING_REMOVALS_KEY)
				: registrationStore.set(PENDING_REMOVALS_KEY, serializePendingRemovals(removals)),
		requestPermission: requestNotificationPermission,
		fetchToken: fetchExpoToken,
		registerDevice: (request) => reelvault.notifications.registerDevice(request),
		unregisterDevice: (deviceId) => reelvault.notifications.deleteDevice(deviceId),
		subscribeToTokenChanges: (listener) => {
			const subscription = addPushTokenListener(() => listener());
			return () => subscription.remove();
		},
	};
}
