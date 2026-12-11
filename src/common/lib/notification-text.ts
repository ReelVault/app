export interface NotificationTextMessages {
	notificationWorkerFailed: () => string;
	notificationUpdateAvailable: () => string;
	notificationLibraryScanCompleted: () => string;
	notificationPlaybackEnded: () => string;
	notificationDownloadCompleted: () => string;
}

const KEY_SEPARATOR = /[._]/;
const WHITESPACE = /\s/;

const KNOWN_TEXTS: Partial<Record<string, (messages: NotificationTextMessages) => string>> = {
	"notification.worker_failed": (messages) => messages.notificationWorkerFailed(),
	"notification.update_available_server": (messages) => messages.notificationUpdateAvailable(),
	"notification.library_scan_completed": (messages) => messages.notificationLibraryScanCompleted(),
	"notification.playback_session_ended": (messages) => messages.notificationPlaybackEnded(),
	"notification.download_completed": (messages) => messages.notificationDownloadCompleted(),
};

export function humanizeNotificationText(text: string): string {
	if (!KEY_SEPARATOR.test(text) || WHITESPACE.test(text)) return text;
	const words = text.split(KEY_SEPARATOR).filter((word) => word.length > 0);
	if (words[0] === "notification") words.shift();
	const joined = words.map((word) => word.toLowerCase()).join(" ");
	return joined.charAt(0).toUpperCase() + joined.slice(1);
}

export function translateNotificationText(text: string, messages: NotificationTextMessages): string {
	const known = Object.hasOwn(KNOWN_TEXTS, text) ? KNOWN_TEXTS[text] : undefined;
	if (known !== undefined) return known(messages);
	return humanizeNotificationText(text);
}
