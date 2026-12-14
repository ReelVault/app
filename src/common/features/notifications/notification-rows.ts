import type { AppMessages } from "@/common/i18n/messages";
import { translateNotificationText } from "@/common/lib/notification-text";

export interface NotificationLike {
	id: string;
	title: string;
	message: string | null;
	data?: unknown;
	/** RFC 3339 timestamp from the SDK; formatting happens at the UI boundary. */
	createdAt: string;
	readAt: string | null;
}

export interface NotificationRowModel {
	id: string;
	title: string;
	message: string | undefined;
	date: string;
	unread: boolean;
}

/** Precomputes the translated text and formatted date once per notification list instead of once per row render. */
export function buildNotificationRows(
	items: readonly NotificationLike[],
	messages: AppMessages,
	formatDate: (timestamp: string) => string,
): NotificationRowModel[] {
	return items.map((item) => ({
		id: item.id,
		title: translateNotificationText(item.title, messages, item.data),
		message: item.message === null ? undefined : translateNotificationText(item.message, messages, item.data),
		date: formatDate(item.createdAt),
		unread: item.readAt === null,
	}));
}
