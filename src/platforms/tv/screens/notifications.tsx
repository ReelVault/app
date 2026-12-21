import type { Notification } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { memo, type ReactElement, useCallback, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { buildNotificationRows, type NotificationRowModel } from "@/common/features/notifications/notification-rows";
import { useNotificationsScreen } from "@/common/features/notifications/use-notifications-screen";
import { useSessionStore } from "@/common/features/session/session-store";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { inAppRouteFromPushLink } from "@/common/lib/notification-link";
import { translateNotificationText } from "@/common/lib/notification-text";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvPageShell } from "@/platforms/tv/ui/tv-page-shell";
import { TvQueryStatus } from "@/platforms/tv/ui/tv-query-status";
import { TvText } from "@/platforms/tv/ui/tv-text";

const DETAIL_WIDTH = tvSize(340);
const DOT_SIZE = tvSize(10);
const DATE_FORMAT = new Intl.DateTimeFormat(currentMessageLocale(), { dateStyle: "medium", timeStyle: "short" });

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
		minHeight: tvSize(72),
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
		<TvFocusable
			ring={false}
			scale={1.02}
			accessibilityLabel={[title, message, unread ? t().notificationsUnreadState() : undefined].filter(Boolean).join(". ")}
			onFocus={() => onFocus(id)}
			onPress={() => onPress(id, unread)}
		>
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
	onOpen: (notification: Notification) => void;
	onDelete: (id: string) => void;
}

function NotificationDetail({ notification, onMarkRead, onOpen, onDelete }: NotificationDetailProps) {
	const { navigation } = useMeNavigation();
	const messages = t();
	const title = translateNotificationText(notification.title, messages, notification.data);
	const message = notification.message ? translateNotificationText(notification.message, messages, notification.data) : undefined;
	const openRoute = inAppRouteFromPushLink(notification.link, navigation, "tv");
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
				{openRoute !== undefined ? <TvButton label={messages.notificationsOpen()} onPress={() => onOpen(notification)} /> : null}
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
	const { navigation } = useMeNavigation();
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const messages = t();
	const [selectedId, setSelectedId] = useState<string>();
	const { unreadOnly, setUnreadOnly, query, items, unreadCount, markRead, markAllRead, remove } = useNotificationsScreen();
	const rows = useMemo(
		() => buildNotificationRows(items, messages, (timestamp) => DATE_FORMAT.format(new Date(timestamp))),
		[items, messages],
	);
	const selected = items.find((item) => item.id === selectedId);
	const handleRowFocus = useCallback((id: string) => setSelectedId(id), []);
	const handleRowPress = useCallback(
		(id: string, unread: boolean) => {
			if (unread) markRead(id);
			setSelectedId(id);
		},
		[markRead],
	);
	const listRef = useRef<FlatList<NotificationRowModel>>(null);
	const handleToggleUnreadOnly = useCallback(() => {
		setUnreadOnly((current) => !current);
		listRef.current?.scrollToOffset({ offset: 0, animated: false });
	}, [setUnreadOnly]);
	const handleOpen = useCallback(
		(notification: Notification) => {
			if (notification.readAt === null) markRead(notification.id);
			const route = inAppRouteFromPushLink(notification.link, navigation, "tv");
			if (route !== undefined) router.push(route);
		},
		[markRead, navigation, router],
	);

	const showRetryMore = useRetryAfterFailure(
		query.isFetchingNextPage,
		query.isError && items.length > 0,
		retryResetKeyWithIdentity(serverUrl, activeProfileId, String(unreadOnly)),
	);
	let listFooter: ReactElement | undefined;
	if (showRetryMore) {
		listFooter = <TvButton label={messages.retryButton()} onPress={() => retryLoadedPages(query)} />;
	} else if (query.isFetchingNextPage) {
		listFooter = <TvText variant="caption">{messages.loadingGeneric()}</TvText>;
	}

	return (
		<TvPageShell title={messages.notificationsTitle()}>
			<View style={styles.body}>
				<View style={styles.column}>
					<TvListRow label={messages.notificationsUnreadOnly()} toggle={unreadOnly} onPress={handleToggleUnreadOnly} />
					<FlatList
						ref={listRef}
						removeClippedSubviews={false}
						data={rows}
						keyExtractor={(item) => item.id}
						initialNumToRender={8}
						maxToRenderPerBatch={4}
						windowSize={3}
						updateCellsBatchingPeriod={50}
						style={styles.list}
						contentContainerStyle={styles.listContent}
						onEndReachedThreshold={0.5}
						onEndReached={() => {
							loadNextPage(query);
						}}
						ListEmptyComponent={
							<TvQueryStatus
								loading={query.isPending}
								failed={query.isError}
								emptyMessage={messages.notificationsEmpty()}
								onRetry={() => detach(query.refetch())}
								retryResetKey={String(unreadOnly)}
							/>
						}
						ListFooterComponent={listFooter}
						renderItem={({ item, index }) => (
							<TvAutoFocus initial={index === 0} style={styles.cell}>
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
							</TvAutoFocus>
						)}
					/>
				</View>
				<View style={styles.side}>
					<TvButton
						label={messages.notificationsMarkAllRead()}
						disabled={markAllRead.isPending || unreadCount?.count === 0}
						onPress={() => markAllRead.mutate()}
					/>
					{selected !== undefined ? (
						<NotificationDetail
							notification={selected}
							onMarkRead={markRead}
							onOpen={handleOpen}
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
