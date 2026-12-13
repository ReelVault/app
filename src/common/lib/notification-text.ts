export interface NotificationTextMessages {
	notificationWorkerFailed: () => string;
	notificationUpdateAvailable: () => string;
	notificationUpdateAvailableWeb: () => string;
	notificationLibraryScanCompleted: () => string;
	notificationPlaybackEnded: () => string;
	notificationDownloadCompleted: () => string;
	notificationNewEpisode: (showTitle: string | null, seasonNumber: number | null, episodeNumber: number | null) => string;
	notificationNewEpisodeDigest: (showTitle: string | null, count: number | null) => string;
	notificationLibraryAdded: (libraryTitle: string | null) => string;
	notificationLibraryChanged: (libraryTitle: string | null) => string;
	notificationLibraryAddedDigest: (libraryTitle: string | null, count: number | null) => string;
	notificationDigest: (count: number | null) => string;
}

const KEY_SEPARATOR = /[._]/;
const WHITESPACE = /\s/;

type NotificationTextRenderer = (messages: NotificationTextMessages, data: Record<string, unknown> | null) => string;

function stringParam(data: Record<string, unknown> | null, key: string): string | null {
	const value = data?.[key];
	return typeof value === "string" && value.trim() !== "" ? value : null;
}

function numberParam(data: Record<string, unknown> | null, key: string): number | null {
	const value = data?.[key];
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isRecord(data: unknown): data is Record<string, unknown> {
	return typeof data === "object" && data !== null && !Array.isArray(data);
}

function recordParam(data: unknown): Record<string, unknown> | null {
	return isRecord(data) ? data : null;
}

const KNOWN_TEXTS: Partial<Record<string, NotificationTextRenderer>> = {
	"notification.worker_failed": (messages) => messages.notificationWorkerFailed(),
	"notification.update_available_server": (messages) => messages.notificationUpdateAvailable(),
	"notification.update_available_web": (messages) => messages.notificationUpdateAvailableWeb(),
	"notification.library_scan_completed": (messages) => messages.notificationLibraryScanCompleted(),
	"notification.playback_session_ended": (messages) => messages.notificationPlaybackEnded(),
	"notification.download_completed": (messages) => messages.notificationDownloadCompleted(),
	"notification.new_episode": (messages, data) =>
		messages.notificationNewEpisode(stringParam(data, "showTitle"), numberParam(data, "seasonNumber"), numberParam(data, "episodeNumber")),
	"notification.new_episode_digest": (messages, data) =>
		messages.notificationNewEpisodeDigest(stringParam(data, "showTitle"), numberParam(data, "count")),
	"notification.library_added": (messages, data) =>
		data?.change === "changed"
			? messages.notificationLibraryChanged(stringParam(data, "libraryTitle"))
			: messages.notificationLibraryAdded(stringParam(data, "libraryTitle")),
	"notification.library_added_digest": (messages, data) =>
		messages.notificationLibraryAddedDigest(stringParam(data, "libraryTitle"), numberParam(data, "count")),
	"notification.digest": (messages, data) => messages.notificationDigest(numberParam(data, "count")),
};

export function humanizeNotificationText(text: string): string {
	if (!KEY_SEPARATOR.test(text) || WHITESPACE.test(text)) return text;
	const words = text.split(KEY_SEPARATOR).filter((word) => word.length > 0);
	if (words[0] === "notification") words.shift();
	const joined = words.map((word) => word.toLowerCase()).join(" ");
	return joined.charAt(0).toUpperCase() + joined.slice(1);
}

export function translateNotificationText(text: string, messages: NotificationTextMessages, data?: unknown): string {
	const known = Object.hasOwn(KNOWN_TEXTS, text) ? KNOWN_TEXTS[text] : undefined;
	if (known !== undefined) return known(messages, recordParam(data));
	return humanizeNotificationText(text);
}
