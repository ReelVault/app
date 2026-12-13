import type { Announcement } from "@reelvault/sdk/common";

/**
 * The server reuses the id `announcement` for every banner, so the dismissal key
 * includes `updatedAt`: an edit (text, level, link or activation) is a new revision
 * and must be shown again, while the same revision stays hidden. A value stored by
 * the previous format (the bare id) never equals a revision, so an already-dismissed
 * banner reappears once after the update — an accepted one-way migration.
 */
export function announcementRevision(id: string, updatedAt: string): string {
	return `${id}:${updatedAt}`;
}

export function isAnnouncementDismissed(
	dismissedRevision: string | undefined,
	announcement: Pick<Announcement, "id" | "updatedAt">,
): boolean {
	return dismissedRevision === announcementRevision(announcement.id, announcement.updatedAt);
}
