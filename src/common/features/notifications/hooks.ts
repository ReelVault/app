import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

const PAGE_SIZE = 30;

type NotificationPage = Awaited<ReturnType<typeof fetchNotificationsPage>>;

function fetchNotificationsPage(page: number, unreadOnly: boolean) {
	return reelvault.notifications.getPage({ page, limit: PAGE_SIZE, unreadOnly });
}

function invalidateNotifications(): void {
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.notifications }));
}

function notifyMutationError(): void {
	showToast(t().errorGeneric(), "error");
}

interface UseNotificationsPageOptions {
	page: number;
	unreadOnly: boolean;
}

export function useNotificationsPage({ page, unreadOnly }: UseNotificationsPageOptions) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useInfiniteQuery({
		queryKey: [...queryKeys.notifications, "page", unreadOnly],
		initialPageParam: page,
		getNextPageParam: (last: NotificationPage, allPages: NotificationPage[]) =>
			last.page < last.totalPages ? allPages.length + 1 : undefined,
		queryFn: ({ pageParam }: { pageParam: number }) => fetchNotificationsPage(pageParam, unreadOnly),
		enabled: ready,
	});
}

export function useUnreadNotificationCount(enabled = true) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: [...queryKeys.notifications, "unread-count"],
		queryFn: () => reelvault.notifications.getUnreadCount(),
		staleTime: 30_000,
		enabled: enabled && ready,
	});
}

/** Unread notifications about finished downloads; the same query key family lets realtime invalidate both counts. */
export function useUnreadDownloadCount(enabled = true) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: [...queryKeys.notifications, "unread-downloads"],
		queryFn: () => reelvault.notifications.getPage({ page: 1, limit: 1, unreadOnly: true, type: "download_completed" }),
		select: (page) => page.total ?? 0,
		staleTime: 30_000,
		enabled: enabled && ready,
	});
}

function useMarkDownloadNotificationsRead() {
	return useMutation({
		mutationFn: () => reelvault.notifications.markAllRead("download_completed"),
		onSuccess: invalidateNotifications,
		onError: notifyMutationError,
	});
}

/** Clears the download badge once the downloads screen is showing, and again when a new download finishes there. */
export function useAcknowledgeDownloadNotifications(): void {
	const { data: unread } = useUnreadDownloadCount();
	const { mutate } = useMarkDownloadNotificationsRead();

	useEffect(() => {
		if ((unread ?? 0) > 0) mutate();
	}, [unread, mutate]);
}

export function useMarkNotificationRead() {
	return useMutation({
		mutationFn: (id: string) => reelvault.notifications.markRead(id),
		onSuccess: invalidateNotifications,
		onError: notifyMutationError,
	});
}

export function useMarkAllNotificationsRead() {
	return useMutation({
		mutationFn: () => reelvault.notifications.markAllRead(),
		onSuccess: invalidateNotifications,
		onError: notifyMutationError,
	});
}

export function useDeleteNotification() {
	return useMutation({
		mutationFn: (id: string) => reelvault.notifications.delete(id),
		onSuccess: invalidateNotifications,
		onError: notifyMutationError,
	});
}
