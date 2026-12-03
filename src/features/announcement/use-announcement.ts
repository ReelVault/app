import type { Announcement } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { LocalKvPersistentStore } from "@/client/local-kv";
import { reelvault } from "@/client/runtime";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";

const DISMISSED_KEY = "announcement.dismissed";
const STALE_TIME = 300_000;

const store = new LocalKvPersistentStore();

export function useAnnouncement(): {
	announcement: Announcement | undefined;
	dismissed: boolean;
	dismiss: () => void;
} {
	const [dismissedId, setDismissedId] = useState<string | undefined>();
	const bootstrap = useQuery({
		queryKey: ["bootstrap"],
		queryFn: () => reelvault.bootstrap.get(),
		staleTime: STALE_TIME,
		select: (data) => data.announcement,
	});

	useEffect(() => {
		let active = true;
		const loadDismissed = async (): Promise<void> => {
			try {
				const stored = await store.get(DISMISSED_KEY);
				if (active) setDismissedId(stored);
			} catch {
				noop();
			}
		};
		detach(loadDismissed());
		return () => {
			active = false;
		};
	}, []);

	const selected = bootstrap.data;
	const announcement = selected?.active === true ? selected : undefined;
	const dismissed = announcement !== undefined && dismissedId === announcement.id;

	const dismiss = useCallback(() => {
		if (announcement === undefined) return;
		setDismissedId(announcement.id);
		detach(store.set(DISMISSED_KEY, announcement.id));
	}, [announcement]);

	return { announcement, dismissed, dismiss };
}
