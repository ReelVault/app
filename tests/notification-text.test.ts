import { describe, expect, test } from "bun:test";

import { humanizeNotificationText, type NotificationTextMessages, translateNotificationText } from "@/common/lib/notification-text";

import { checkProperty, custom } from "./helpers/property.helper";

const messages: NotificationTextMessages = {
	notificationWorkerFailed: () => "A server task failed",
	notificationUpdateAvailable: () => "Server update available",
	notificationUpdateAvailableWeb: () => "Web update available",
	notificationLibraryScanCompleted: () => "Library scan completed",
	notificationPlaybackEnded: () => "Playback ended",
	notificationDownloadCompleted: () => "Download finished",
	notificationNewEpisode: (showTitle, seasonNumber, episodeNumber) => `New episode:${showTitle}:${seasonNumber}:${episodeNumber}`,
	notificationNewEpisodeDigest: (showTitle, count) => `New episodes:${showTitle}:${count}`,
	notificationLibraryAdded: (libraryTitle) => `Library added:${libraryTitle}`,
	notificationLibraryChanged: (libraryTitle) => `Library changed:${libraryTitle}`,
	notificationLibraryAddedDigest: (libraryTitle, count) => `Library changes:${libraryTitle}:${count}`,
	notificationDigest: (count) => `Summary:${count}`,
	notificationUpdateFailed: (component) => `Update failed:${component}`,
	notificationBackupVerificationFailed: () => "Backup verification failed",
	notificationBackupStale: () => "Backup is stale",
	notificationMemoryHigh: (percent) => `Memory high:${percent}`,
	notificationMemoryCritical: (percent) => `Memory critical:${percent}`,
	notificationDiskLow: (percent) => `Disk low:${percent}`,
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

	test("maps the web update key instead of humanizing it", () => {
		expect(translateNotificationText("notification.update_available_web", messages)).toBe("Web update available");
	});

	test("fills new-episode params from data", () => {
		const data = { showTitle: "Severance", seasonNumber: 2, episodeNumber: 5, episodeTitle: "Pilot" };

		expect(translateNotificationText("notification.new_episode", messages, data)).toBe("New episode:Severance:2:5");
	});

	test("passes nulls for missing or mistyped new-episode params", () => {
		expect(translateNotificationText("notification.new_episode", messages, { showTitle: 7, seasonNumber: "2" })).toBe(
			"New episode:null:null:null",
		);
		expect(translateNotificationText("notification.new_episode", messages)).toBe("New episode:null:null:null");
		expect(translateNotificationText("notification.new_episode", messages, "not-a-record")).toBe("New episode:null:null:null");
	});

	test("fills digest counts from data", () => {
		expect(translateNotificationText("notification.new_episode_digest", messages, { showTitle: "Severance", count: 4 })).toBe(
			"New episodes:Severance:4",
		);
		expect(translateNotificationText("notification.library_added_digest", messages, { libraryTitle: "Movies", count: 3 })).toBe(
			"Library changes:Movies:3",
		);
		expect(translateNotificationText("notification.digest", messages, { count: 9 })).toBe("Summary:9");
		expect(translateNotificationText("notification.digest", messages, { count: "9" })).toBe("Summary:null");
	});

	test("distinguishes added and changed library notifications", () => {
		expect(translateNotificationText("notification.library_added", messages, { libraryTitle: "Movies", change: "added" })).toBe(
			"Library added:Movies",
		);
		expect(translateNotificationText("notification.library_added", messages, { libraryTitle: "Movies", change: "changed" })).toBe(
			"Library changed:Movies",
		);
		expect(translateNotificationText("notification.library_added", messages, { libraryTitle: null })).toBe("Library added:null");
	});

	test("maps server admin keys instead of humanizing them", () => {
		expect(translateNotificationText("notification.update_failed", messages, { component: "server", version: "1.7.0" })).toBe(
			"Update failed:server",
		);
		expect(translateNotificationText("notification.update_failed", messages)).toBe("Update failed:null");
		expect(translateNotificationText("notification.update_failed", messages, { component: 7 })).toBe("Update failed:null");
		expect(translateNotificationText("notification.backup_verification_failed", messages, { reason: "checksum", fileName: "a.db" })).toBe(
			"Backup verification failed",
		);
		expect(translateNotificationText("notification.backup_stale", messages, { lastSuccessAt: null, ageMs: 1 })).toBe("Backup is stale");
	});

	test("rounds resource percents and drops non-numeric readings", () => {
		expect(translateNotificationText("system.memory_high", messages, { percent: 87.4 })).toBe("Memory high:87");
		expect(translateNotificationText("system.memory_critical", messages, { percent: 99.6 })).toBe("Memory critical:100");
		expect(translateNotificationText("system.disk_low", messages, { percent: 92.2 })).toBe("Disk low:92");
		expect(translateNotificationText("system.disk_low", messages, { percent: "87" })).toBe("Disk low:null");
		expect(translateNotificationText("system.disk_low", messages)).toBe("Disk low:null");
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
