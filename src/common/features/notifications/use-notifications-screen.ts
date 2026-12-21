import { useMemo, useState } from "react";

import { flattenPages } from "@/common/features/browse/infinite-list";
import {
	useDeleteNotification,
	useMarkAllNotificationsRead,
	useMarkNotificationRead,
	useNotificationsPage,
	useUnreadNotificationCount,
} from "@/common/features/notifications/hooks";

/**
 * Shared state of the notifications screens: the unread-only filter, the
 * paged query and the mark-read, delete and mark-all-read mutations. Each
 * platform renders the notifications with its own layout and date format.
 */
export function useNotificationsScreen() {
	const [unreadOnly, setUnreadOnly] = useState(false);
	const query = useNotificationsPage({ page: 1, unreadOnly });
	const { mutate: markRead } = useMarkNotificationRead();
	const markAllRead = useMarkAllNotificationsRead();
	const { mutate: remove } = useDeleteNotification();
	const { data: unreadCount } = useUnreadNotificationCount();
	const items = useMemo(() => flattenPages(query.data?.pages), [query.data?.pages]);

	return { unreadOnly, setUnreadOnly, query, items, unreadCount, markRead, markAllRead, remove };
}
