export type DeviceNotificationCategory = "updates" | "library" | "system" | "security";
export type ServerNotificationCategory = Exclude<DeviceNotificationCategory, "updates">;

const LIBRARY_TYPES = /^(new_episode|library_added)/;
const SECURITY_TYPES = /^(auth|security)/;

export function categoryForNotificationType(type: string): ServerNotificationCategory {
	if (LIBRARY_TYPES.test(type)) return "library";
	if (SECURITY_TYPES.test(type)) return "security";
	return "system";
}
