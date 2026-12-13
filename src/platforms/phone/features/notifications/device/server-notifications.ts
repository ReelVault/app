import type { RealtimeEventMap } from "@reelvault/sdk/common";
import { t } from "@/common/i18n/messages";
import { inAppRouteFromPushLink } from "@/common/lib/notification-link";
import { translateNotificationText } from "@/common/lib/notification-text";
import { categoryForNotificationType } from "./categories";
import { presentDeviceNotification } from "./notifications";

type NotificationCreatedEvent = RealtimeEventMap["notification:created"];

export function isNotificationCreatedEvent(value: unknown): value is NotificationCreatedEvent {
	return (
		typeof value === "object" &&
		value !== null &&
		"id" in value &&
		typeof value.id === "string" &&
		"title" in value &&
		typeof value.title === "string"
	);
}

function notificationUrl(link: unknown): string {
	return inAppRouteFromPushLink(link) ?? "/notifications";
}

export async function presentServerNotification(event: NotificationCreatedEvent): Promise<void> {
	if (typeof event.id !== "string" || typeof event.title !== "string") return;
	const category = categoryForNotificationType(typeof event.type === "string" ? event.type : "");
	const messages = t();
	const title = translateNotificationText(event.title, messages, event.data);
	const body = typeof event.message === "string" ? translateNotificationText(event.message, messages, event.data) : undefined;
	await presentDeviceNotification({
		category,
		title,
		...(body === undefined ? {} : { body }),
		url: notificationUrl(event.link),
		dedupeKey: `server:${event.id}`,
	});
}
