import { describe, expect, test } from "bun:test";

import { buildNotificationRows, type NotificationLike } from "../src/common/features/notifications/notification-rows";
import { en } from "../src/common/i18n/locales/en";

const formatDate = (timestamp: string): string => new Date(timestamp).toISOString();

function item(overrides: Partial<NotificationLike> = {}): NotificationLike {
	return {
		id: "n1",
		title: "media_added",
		message: null,
		createdAt: "2026-01-02T03:04:05.000Z",
		readAt: null,
		...overrides,
	};
}

describe("buildNotificationRows", () => {
	test("maps id, translated title, formatted date and unread state", () => {
		const rows = buildNotificationRows([item()], en, formatDate);

		expect(rows).toHaveLength(1);
		expect(rows[0]?.id).toBe("n1");
		expect(rows[0]?.title.length).toBeGreaterThan(0);
		expect(rows[0]?.date).toBe("2026-01-02T03:04:05.000Z");
		expect(rows[0]?.unread).toBe(true);
	});

	test("leaves the message undefined when the notification has none", () => {
		const rows = buildNotificationRows([item({ message: null })], en, formatDate);

		expect(rows[0]?.message).toBeUndefined();
	});

	test("translates a present message and marks read notifications", () => {
		const rows = buildNotificationRows([item({ message: "media_added", readAt: "2026-01-03T00:00:00.000Z" })], en, formatDate);

		expect(rows[0]?.message?.length).toBeGreaterThan(0);
		expect(rows[0]?.unread).toBe(false);
	});

	test("fills notification params from the item data", () => {
		const rows = buildNotificationRows(
			[
				item({
					title: "notification.new_episode",
					data: { showTitle: "Severance", seasonNumber: 2, episodeNumber: 5 },
				}),
			],
			en,
			formatDate,
		);

		expect(rows[0]?.title).toBe("New episode: Severance S2E5");
	});

	test("fills server admin params from the item data", () => {
		const disk = buildNotificationRows([item({ title: "system.disk_low", data: { percent: 87.4 } })], en, formatDate);
		const update = buildNotificationRows([item({ title: "notification.update_failed", data: { component: "server" } })], en, formatDate);

		expect(disk[0]?.title).toBe("Low disk space (87% used)");
		expect(update[0]?.title).toBe("An update failed to install: server");
	});

	test("preserves the input order", () => {
		const rows = buildNotificationRows([item({ id: "a" }), item({ id: "b" })], en, formatDate);

		expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
	});
});
