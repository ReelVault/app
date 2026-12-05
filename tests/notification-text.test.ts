import { describe, expect, test } from "bun:test";
import { humanizeNotificationText, type NotificationTextMessages, translateNotificationText } from "@/lib/notification-text";

const messages: NotificationTextMessages = {
	notificationWorkerFailed: () => "A server task failed",
	notificationUpdateAvailable: () => "Server update available",
	notificationLibraryScanCompleted: () => "Library scan completed",
	notificationPlaybackEnded: () => "Playback ended",
};

describe("notification text", () => {
	test("does not resolve inherited object keys as known texts", () => {
		expect(translateNotificationText("constructor", messages)).toBe("constructor");
		expect(translateNotificationText("toString", messages)).toBe("toString");
	});

	test("maps known keys to translated text", () => {
		expect(translateNotificationText("notification.worker_failed", messages)).toBe("A server task failed");
		expect(translateNotificationText("notification.update_available_server", messages)).toBe("Server update available");
		expect(translateNotificationText("notification.library_scan_completed", messages)).toBe("Library scan completed");
		expect(translateNotificationText("notification.playback_session_ended", messages)).toBe("Playback ended");
	});

	test("humanizes unknown dotted and snake_case keys", () => {
		expect(humanizeNotificationText("notification.download_completed")).toBe("Download completed");
		expect(humanizeNotificationText("library.scan_started")).toBe("Library scan started");
		expect(translateNotificationText("notification.download_completed", messages)).toBe("Download completed");
	});

	test("leaves human titles unchanged", () => {
		expect(humanizeNotificationText("New bug report: crash")).toBe("New bug report: crash");
		expect(translateNotificationText("New bug report: crash", messages)).toBe("New bug report: crash");
	});
});
