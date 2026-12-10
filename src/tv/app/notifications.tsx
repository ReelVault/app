import type { Notification } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import {
	useDeleteNotification,
	useMarkAllNotificationsRead,
	useMarkNotificationRead,
	useNotificationsPage,
} from "@/features/notifications/hooks";
import { buildNotificationRows } from "@/features/notifications/notification-rows";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { translateNotificationText } from "@/lib/notification-text";
import { TvButton } from "@/tv/ui/tv-button";
import { TvFocusable } from "@/tv/ui/tv-focusable";
import { TvListRow } from "@/tv/ui/tv-list-row";
import { TvPageShell } from "@/tv/ui/tv-page-shell";
import { TvQueryStatus } from "@/tv/ui/tv-query-status";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const DETAIL_WIDTH = 340;
const DOT_SIZE = 10;
const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const styles = StyleSheet.create({
	body: {
		flex: 1,
		flexDirection: "row",
		gap: 32,
	},
	column: {
		flex: 1,
		gap: 12,
	},
	list: {
		flex: 1,
	},
	listContent: {
		paddingHorizontal: 12,
		paddingTop: 4,
		paddingBottom: tvMetrics.safeBottom * 2,
	},
	cell: {
		marginBottom: 10,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
		minHeight: 72,
		paddingHorizontal: 20,
		paddingVertical: 12,
		borderRadius: tvMetrics.radius,
	},
	rowBody: {
		flex: 1,
		gap: 4,
	},
	titleLine: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
	},
	titleText: {
		flex: 1,
	},
	dot: {
		width: DOT_SIZE,
		height: DOT_SIZE,
		borderRadius: DOT_SIZE / 2,
	},
	side: {
		width: DETAIL_WIDTH,
		gap: 16,
	},
	detail: {
		gap: 12,
		padding: 20,
		borderRadius: tvMetrics.radiusLg,
		backgroundColor: tvColors.surface,
	},
	actions: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 12,
		paddingTop: 4,
	},
});

function rowBackground(focused: boolean, selected: boolean) {
	if (focused) return tvColors.focusFill;
	return selected ? tvColors.surfaceElevated : tvColors.surface;
}

interface NotificationRowProps {
	id: string;
	title: string;
	message: string | undefined;
	date: string;
	unread: boolean;
	selected: boolean;
	onFocus: (id: string) => void;
	onPress: (id: string, unread: boolean) => void;
}

const NotificationRow = memo(function NotificationRow({
	id,
	title,
	message,
	date,
	unread,
	selected,
	onFocus,
	onPress,
}: NotificationRowProps) {
	return (
		<TvFocusable ring={false} scale={1.02} accessibilityLabel={title} onFocus={() => onFocus(id)} onPress={() => onPress(id, unread)}>
			{({ focused }) => {
				const foreground = focused ? tvColors.focusText : tvColors.textPrimary;
				const secondary = focused ? tvColors.focusText : tvColors.textSecondary;
				return (
					<View style={[styles.row, { backgroundColor: rowBackground(focused, selected) }]}>
						<View style={styles.rowBody}>
							<View style={styles.titleLine}>
								{unread ? <View style={[styles.dot, { backgroundColor: focused ? tvColors.focusText : tvColors.accent }]} /> : null}
								<TvText variant="label" numberOfLines={1} color={foreground} style={styles.titleText}>
									{title}
								</TvText>
							</View>
							{message !== undefined ? (
								<TvText variant="caption" numberOfLines={1} color={secondary}>
									{message}
								</TvText>
							) : null}
						</View>
						<TvText variant="caption" color={secondary}>
							{date}
						</TvText>
					</View>
				);
			}}
		</TvFocusable>
	);
});

interface NotificationDetailProps {
	notification: Notification;
	onMarkRead: (id: string) => void;
	onDelete: (id: string) => void;
}

function NotificationDetail({ notification, onMarkRead, onDelete }: NotificationDetailProps) {
	const messages = t();
	const title = translateNotificationText(notification.title, messages);
	const message = notification.message ? translateNotificationText(notification.message, messages) : undefined;
	return (
		<View style={styles.detail}>
			<TvText variant="heading" numberOfLines={3}>
				{title}
			</TvText>
			{message !== undefined ? (
				<TvText variant="body" numberOfLines={8}>
					{message}
				</TvText>
			) : null}
			<TvText variant="caption">{DATE_FORMAT.format(new Date(notification.createdAt))}</TvText>
			<View style={styles.actions}>
				{notification.readAt === null ? (
					<TvButton label={messages.notificationsMarkRead()} primary onPress={() => onMarkRead(notification.id)} />
				) : null}
				<TvButton label={messages.notificationsDelete()} onPress={() => onDelete(notification.id)} />
			</View>
		</View>
	);
}

export default function TvNotificationsScreen() {
	const router = useRouter();
	const messages = t();
	const [unreadOnly, setUnreadOnly] = useState(false);
	const [selectedId, setSelectedId] = useState<string>();
	const query = useNotificationsPage({ page: 1, unreadOnly });
	const { mutate: markRead } = useMarkNotificationRead();
	const markAllRead = useMarkAllNotificationsRead();
	const { mutate: remove } = useDeleteNotification();
	const items = useMemo(() => (query.data?.pages ?? []).flatMap((page) => page.data), [query.data?.pages]);
	const rows = useMemo(() => buildNotificationRows(items, messages, (date) => DATE_FORMAT.format(date)), [items, messages]);
	const selected = items.find((item) => item.id === selectedId);
	const handleRowFocus = useCallback((id: string) => setSelectedId(id), []);
	const handleRowPress = useCallback(
		(id: string, unread: boolean) => {
			if (unread) markRead(id);
			setSelectedId(id);
		},
		[markRead],
	);

	return (
		<TvPageShell title={messages.notificationsTitle()} onBack={() => router.back()}>
			<View style={styles.body}>
				<View style={styles.column}>
					<TvListRow label={messages.notificationsUnreadOnly()} toggle={unreadOnly} onPress={() => setUnreadOnly((current) => !current)} />
					<FlatList
						data={rows}
						keyExtractor={(item) => item.id}
						style={styles.list}
						contentContainerStyle={styles.listContent}
						onEndReachedThreshold={0.5}
						onEndReached={() => {
							if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
						}}
						ListEmptyComponent={
							<TvQueryStatus
								loading={query.isPending}
								failed={query.isError}
								emptyMessage={messages.notificationsEmpty()}
								onRetry={() => detach(query.refetch())}
							/>
						}
						ListFooterComponent={query.isFetchingNextPage ? <TvText variant="caption">{messages.loadingGeneric()}</TvText> : undefined}
						renderItem={({ item }) => (
							<View style={styles.cell}>
								<NotificationRow
									id={item.id}
									title={item.title}
									message={item.message}
									date={item.date}
									unread={item.unread}
									selected={item.id === selectedId}
									onFocus={handleRowFocus}
									onPress={handleRowPress}
								/>
							</View>
						)}
					/>
				</View>
				<View style={styles.side}>
					<TvButton label={messages.notificationsMarkAllRead()} disabled={markAllRead.isPending} onPress={() => markAllRead.mutate()} />
					{selected !== undefined ? (
						<NotificationDetail
							notification={selected}
							onMarkRead={markRead}
							onDelete={(id) => {
								remove(id);
								setSelectedId(undefined);
							}}
						/>
					) : null}
				</View>
			</View>
		</TvPageShell>
	);
}
