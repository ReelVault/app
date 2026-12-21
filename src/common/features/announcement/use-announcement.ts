import type { Announcement } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { useSessionStore } from "@/common/features/session/session-store";
import { announcementQueryOptions } from "@/common/features/viewer/use-viewer";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";

import { announcementRevision, isAnnouncementDismissed } from "./announcement-dismissal";

const DISMISSED_KEY = "announcement.dismissed";

const store = new LocalKvPersistentStore();

export function useAnnouncement(): {
	announcement: Announcement | undefined;
	dismissed: boolean;
	dismiss: () => void;
} {
	const ready = useSessionStore((state) => state.status === "ready");
	const [dismissedRevision, setDismissedRevision] = useState<string | undefined>();
	const [dismissedLoaded, setDismissedLoaded] = useState(false);
	const published = useQuery({
		...announcementQueryOptions(),
		enabled: ready,
	});

	useEffect(() => {
		let active = true;
		const loadDismissed = async (): Promise<void> => {
			let stored: string | undefined;
			let read = false;
			try {
				stored = await store.get(DISMISSED_KEY);
				read = true;
			} catch {
				noop();
			}
			if (!active) return;
			if (read) setDismissedRevision(stored);
			setDismissedLoaded(true);
		};
		detach(loadDismissed());
		return () => {
			active = false;
		};
	}, []);

	const selected = published.data;
	const announcement = dismissedLoaded && selected?.active === true ? selected : undefined;
	const dismissed = announcement !== undefined && isAnnouncementDismissed(dismissedRevision, announcement);

	const dismiss = useCallback(() => {
		if (announcement === undefined) return;
		const revision = announcementRevision(announcement.id, announcement.updatedAt);
		setDismissedRevision(revision);
		detach(store.set(DISMISSED_KEY, revision));
	}, [announcement]);

	return { announcement, dismissed, dismiss };
}
