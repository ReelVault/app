import { describe, expect, test } from "bun:test";

import { announcementRevision, isAnnouncementDismissed } from "@/common/features/announcement/announcement-dismissal";

const announcement = { id: "announcement", updatedAt: "2026-12-01T10:00:00.000Z" };

describe("announcementRevision", () => {
	test("joins the id and updatedAt of the announcement", () => {
		expect(announcementRevision(announcement.id, announcement.updatedAt)).toBe("announcement:2026-12-01T10:00:00.000Z");
	});
});

describe("isAnnouncementDismissed", () => {
	test("hides only the exact revision that was dismissed", () => {
		const revision = announcementRevision(announcement.id, announcement.updatedAt);

		expect(isAnnouncementDismissed(revision, announcement)).toBe(true);
	});

	test("shows the announcement again after an edit renews updatedAt under the same id", () => {
		const revision = announcementRevision(announcement.id, announcement.updatedAt);
		const edited = { ...announcement, updatedAt: "2026-12-13T10:00:00.000Z" };

		expect(isAnnouncementDismissed(revision, edited)).toBe(false);
	});

	test("does not match a dismissal stored in the previous bare-id format", () => {
		expect(isAnnouncementDismissed(announcement.id, announcement)).toBe(false);
	});

	test("does not match another announcement id or a missing dismissal", () => {
		const revision = announcementRevision(announcement.id, announcement.updatedAt);

		expect(isAnnouncementDismissed(revision, { ...announcement, id: "other" })).toBe(false);
		expect(isAnnouncementDismissed(undefined, announcement)).toBe(false);
	});
});
