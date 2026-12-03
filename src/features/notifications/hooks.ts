import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { detach } from "@/lib/detach";

const PAGE_SIZE = 30;

type NotificationPage = Awaited<ReturnType<typeof fetchNotificationsPage>>;

function fetchNotificationsPage(page: number, unreadOnly: boolean) {
	return reelvault.notifications.getPage({ page, limit: PAGE_SIZE, unreadOnly });
}

function invalidateNotifications(): void {
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.notifications }));
}

interface UseNotificationsPageOptions {
	page: number;
	unreadOnly: boolean;
}

export function useNotificationsPage({ page, unreadOnly }: UseNotificationsPageOptions) {
	return useInfiniteQuery({
		queryKey: [...queryKeys.notifications, "page", unreadOnly],
		initialPageParam: page,
		getNextPageParam: (last: NotificationPage, allPages: NotificationPage[]) =>
			last.page < last.totalPages ? allPages.length + 1 : undefined,
		queryFn: ({ pageParam }: { pageParam: number }) => fetchNotificationsPage(pageParam, unreadOnly),
	});
}

export function useUnreadNotificationCount(enabled = true) {
	return useQuery({
		queryKey: [...queryKeys.notifications, "unread-count"],
		queryFn: () => reelvault.notifications.getUnreadCount(),
		staleTime: 30_000,
		enabled,
	});
}

export function useMarkNotificationRead() {
	return useMutation({
		mutationFn: (id: string) => reelvault.notifications.markRead(id),
		onSuccess: invalidateNotifications,
	});
}

export function useMarkAllNotificationsRead() {
	return useMutation({
		mutationFn: () => reelvault.notifications.markAllRead(),
		onSuccess: invalidateNotifications,
	});
}

export function useDeleteNotification() {
	return useMutation({
		mutationFn: (id: string) => reelvault.notifications.delete(id),
		onSuccess: invalidateNotifications,
	});
}
