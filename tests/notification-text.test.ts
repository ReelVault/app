import { describe, expect, test } from "bun:test";
import { humanizeNotificationText, type NotificationTextMessages, translateNotificationText } from "@/common/lib/notification-text";
import { checkProperty, custom } from "./helpers/property.helper";

const messages: NotificationTextMessages = {
	notificationWorkerFailed: () => "A server task failed",
	notificationUpdateAvailable: () => "Server update available",
	notificationLibraryScanCompleted: () => "Library scan completed",
	notificationPlaybackEnded: () => "Playback ended",
	notificationDownloadCompleted: () => "Download finished",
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
		expect(translateNotificationText("notification.download_completed", messages)).toBe("Download finished");
	});

	test("humanizes unknown dotted and snake_case keys", () => {
		expect(humanizeNotificationText("notification.download_completed")).toBe("Download completed");
		expect(humanizeNotificationText("library.scan_started")).toBe("Library scan started");
		expect(translateNotificationText("library.scan_started", messages)).toBe("Library scan started");
	});

	test("leaves human titles unchanged", () => {
		expect(humanizeNotificationText("New bug report: crash")).toBe("New bug report: crash");
		expect(translateNotificationText("New bug report: crash", messages)).toBe("New bug report: crash");
	});
});

test("any short text translates to a string, and unknown text is only humanized", () => {
	const INHERITED = ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf", "prototype", "isPrototypeOf"];
	const CHARS = "ab._ -0123óŻ";

	checkProperty(
		custom((random) => {
			if (random() < 0.4) return INHERITED[Math.floor(random() * INHERITED.length)] ?? "constructor";

			return Array.from({ length: Math.floor(random() * 20) }, () => CHARS[Math.floor(random() * CHARS.length)] ?? "a").join("");
		}),
		(text) => {
			const translated = translateNotificationText(text, messages);

			expect(typeof translated).toBe("string");
			expect(translated).toBe(humanizeNotificationText(text));
		},
		{ runs: 300, seed: 0x4e4f5449 },
	);
});

test("humanizing is idempotent", () => {
	checkProperty(
		custom((random) => Array.from({ length: Math.floor(random() * 25) }, () => "ab._ -Nż"[Math.floor(random() * 7)] ?? "a").join("")),
		(text) => {
			const once = humanizeNotificationText(text);
			expect(humanizeNotificationText(once)).toBe(once);
		},
		{ runs: 300, seed: 0x48554d41 },
	);
});
