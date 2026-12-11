import { registerDeviceNotificationBridge } from "@/common/features/notifications/device-bridge";
import { releasePushRegistration } from "@/platforms/phone/features/notifications/push/push-registrar";
import { notifyUpdateReady } from "./notifications";
import { isNotificationCreatedEvent, presentServerNotification } from "./server-notifications";

export function registerPhoneDeviceNotifications(): void {
	registerDeviceNotificationBridge({
		releasePushRegistration,
		handleServerNotification: (data) => (isNotificationCreatedEvent(data) ? presentServerNotification(data) : Promise.resolve()),
		notifyUpdateReady,
	});
}
