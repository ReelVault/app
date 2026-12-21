import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import Bell from "lucide-react-native/icons/bell";
import Film from "lucide-react-native/icons/film";
import Info from "lucide-react-native/icons/info";
import Trash2 from "lucide-react-native/icons/trash-2";
import type { ReactElement } from "react";
import { useCallback, useMemo, useRef } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { buildNotificationRows, type NotificationRowModel } from "@/common/features/notifications/notification-rows";
import { useNotificationsScreen } from "@/common/features/notifications/use-notifications-screen";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { inAppRouteFromPushLink } from "@/common/lib/notification-link";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { SwitchRow } from "@/platforms/phone/ui/settings-controls";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	header: {
		paddingBottom: spacing.md,
	},
	markAllButton: {
		alignSelf: "flex-start",
		minHeight: layout.iconButton,
		paddingHorizontal: spacing.md,
	},
	list: {
		paddingBottom: spacing.xxl,
	},
	row: {
		padding: spacing.md,
		minHeight: 72,
		borderRadius: radius.md,
		marginBottom: spacing.sm,
	},
	content: {
		...rowStyle({ gap: "md", align: "center" }),
		flex: 1,
	},
	pressed: {
		opacity: 0.7,
	},
	iconBox: {
		width: layout.iconButton,
		height: layout.iconButton,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
	},
	body: {
		flex: 1,
		gap: spacing.xs,
	},
	title: {
		flex: 1,
	},
	unreadDot: {
		width: spacing.sm,
		height: spacing.sm,
		borderRadius: radius.full,
	},
	meta: {
		gap: spacing.sm,
		alignItems: "flex-end",
	},
	date: {
		textAlign: "right",
	},
	deleteButton: {
		width: layout.iconButton,
		height: layout.iconButton,
		alignItems: "center",
		justifyContent: "center",
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

const DATE_FORMAT = new Intl.DateTimeFormat(currentMessageLocale());

function iconForType(type: string): LucideIcon {
	if (type.includes("playback")) return Film;
	if (type.includes("system")) return Info;
	return Bell;
}

export default function NotificationsScreen() {
	const router = useRouter();
	const { navigation } = useMeNavigation();
	const { colors } = useTheme();
	const messages = t();
	const { unreadOnly, setUnreadOnly, query, items, unreadCount, markRead, markAllRead, remove } = useNotificationsScreen();
	const rows = useMemo(
		() => buildNotificationRows(items, messages, (timestamp) => DATE_FORMAT.format(new Date(timestamp))),
		[items, messages],
	);
	const notificationsById = useMemo(() => new Map(items.map((notification) => [notification.id, notification])), [items]);
	const listRef = useRef<FlashListRef<NotificationRowModel>>(null);
	const handleUnreadOnlyChange = useCallback(
		(next: boolean) => {
			setUnreadOnly(next);
			listRef.current?.scrollToOffset({ offset: 0, animated: false });
		},
		[setUnreadOnly],
	);

	const renderItem = useCallback(
		({ item }: { item: NotificationRowModel }): ReactElement => {
			const Icon = iconForType(notificationsById.get(item.id)?.type ?? "");
			return (
				<Row gap="md" align="center" style={[styles.row, { backgroundColor: item.unread ? colors.surface : colors.background }]}>
					<AppPressable
						style={({ pressed }) => [styles.content, pressed && styles.pressed]}
						accessibilityRole="button"
						accessibilityLabel={[item.title, item.message, item.unread ? t().notificationsUnreadState() : undefined]
							.filter(Boolean)
							.join(". ")}
						onPress={() => {
							if (item.unread) markRead(item.id);
							const route = inAppRouteFromPushLink(notificationsById.get(item.id)?.link, navigation);
							if (route !== undefined) router.push(route);
						}}
					>
						<View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
							<Icon size={iconSize.md} color={colors.textMuted} />
						</View>
						<Stack gap="xs" style={styles.body}>
							<Row gap="sm" align="center">
								<AppText variant="body" numberOfLines={1} style={styles.title}>
									{item.title}
								</AppText>
								{item.unread ? <View style={[styles.unreadDot, { backgroundColor: colors.accent }]} /> : null}
							</Row>
							{item.message ? (
								<AppText variant="label" color={colors.textMuted} numberOfLines={2}>
									{item.message}
								</AppText>
							) : null}
						</Stack>
					</AppPressable>
					<Stack gap="sm" align="flex-end">
						<AppText variant="caption" color={colors.textMuted} style={styles.date}>
							{item.date}
						</AppText>
						<AppPressable
							style={styles.deleteButton}
							hitSlop={8}
							accessibilityRole="button"
							accessibilityLabel={t().notificationsDelete()}
							onPress={() => remove(item.id)}
						>
							<Trash2 size={iconSize.md} color={colors.textMuted} />
						</AppPressable>
					</Stack>
				</Row>
			);
		},
		[colors, markRead, navigation, notificationsById, remove, router],
	);

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(query)} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={t().notificationsTitle()} onBack={() => router.back()} />
			<Stack gap="sm" style={styles.header}>
				<SwitchRow label={t().notificationsUnreadOnly()} value={unreadOnly} onChange={handleUnreadOnlyChange} />
				<AppButton
					label={t().notificationsMarkAllRead()}
					variant="ghost"
					style={styles.markAllButton}
					disabled={markAllRead.isPending || unreadCount?.count === 0}
					onPress={() => markAllRead.mutate()}
				/>
			</Stack>
			<QueryState
				loading={query.isPending}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				retryResetKey={String(unreadOnly)}
				empty={items.length === 0}
				icon={Bell}
				emptyTitle={t().notificationsEmpty()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<FlashList
					ref={listRef}
					data={rows}
					renderItem={renderItem}
					keyExtractor={(item) => item.id}
					contentContainerStyle={styles.list}
					onEndReachedThreshold={0.5}
					onEndReached={() => {
						loadNextPage(query);
					}}
					ListFooterComponent={listFooter}
				/>
			</QueryState>
		</Screen>
	);
}
