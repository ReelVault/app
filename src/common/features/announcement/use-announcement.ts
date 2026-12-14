import type { Announcement } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { announcementRevision, isAnnouncementDismissed } from "./announcement-dismissal";

const DISMISSED_KEY = "announcement.dismissed";
const STALE_TIME = 300_000;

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
		queryKey: ["announcement"],
		queryFn: () => reelvault.announcement.get(),
		staleTime: STALE_TIME,
		enabled: ready,
	});

	useEffect(() => {
		let active = true;
		const loadDismissed = async (): Promise<void> => {
			try {
				const stored = await store.get(DISMISSED_KEY);
				if (active) setDismissedRevision(stored);
			} catch {
				noop();
			} finally {
				if (active) setDismissedLoaded(true);
			}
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
