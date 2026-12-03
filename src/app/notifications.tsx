import type { Notification } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import Bell from "lucide-react-native/icons/bell";
import Film from "lucide-react-native/icons/film";
import Info from "lucide-react-native/icons/info";
import Trash2 from "lucide-react-native/icons/trash-2";
import type { ReactElement } from "react";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { QueryState } from "@/components/ui/query-state";
import { Row, rowStyle } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { SwitchRow } from "@/components/ui/settings-controls";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import {
	useDeleteNotification,
	useMarkAllNotificationsRead,
	useMarkNotificationRead,
	useNotificationsPage,
} from "@/features/notifications/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { translateNotificationText } from "@/lib/notification-text";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	header: {
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.md,
	},
	markAllButton: {
		alignSelf: "flex-start",
		minHeight: layout.iconButton,
		paddingHorizontal: spacing.md,
	},
	list: {
		paddingHorizontal: layout.screenX,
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

const DATE_FORMAT = new Intl.DateTimeFormat();

function iconForType(type: string): LucideIcon {
	if (type.includes("playback")) return Film;
	if (type.includes("system")) return Info;
	return Bell;
}

export default function NotificationsScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const messages = t();
	const [unreadOnly, setUnreadOnly] = useState(false);
	const query = useNotificationsPage({ page: 1, unreadOnly });
	const { mutate: markRead } = useMarkNotificationRead();
	const markAllRead = useMarkAllNotificationsRead();
	const { mutate: remove } = useDeleteNotification();
	const items = (query.data?.pages ?? []).flatMap((page) => page.data);

	const renderItem = useCallback(
		({ item }: { item: Notification }): ReactElement => {
			const Icon = iconForType(item.type);
			const title = translateNotificationText(item.title, messages);
			return (
				<Row gap="md" align="center" style={[styles.row, { backgroundColor: item.readAt === null ? colors.surface : colors.background }]}>
					<AppPressable
						style={({ pressed }) => [styles.content, pressed && styles.pressed]}
						accessibilityRole="button"
						accessibilityLabel={title}
						onPress={() => {
							if (item.readAt === null) markRead(item.id);
						}}
					>
						<View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
							<Icon size={iconSize.md} color={colors.textMuted} />
						</View>
						<Stack gap="xs" style={styles.body}>
							<Row gap="sm" align="center">
								<AppText variant="body" numberOfLines={1} style={styles.title}>
									{title}
								</AppText>
								{item.readAt === null ? <View style={[styles.unreadDot, { backgroundColor: colors.accent }]} /> : null}
							</Row>
							{item.message ? (
								<AppText variant="label" color={colors.textMuted} numberOfLines={2}>
									{translateNotificationText(item.message, messages)}
								</AppText>
							) : null}
						</Stack>
					</AppPressable>
					<Stack gap="sm" align="flex-end">
						<AppText variant="caption" color={colors.textMuted} style={styles.date}>
							{DATE_FORMAT.format(new Date(item.createdAt))}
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
		[colors, messages, markRead, remove],
	);

	return (
		<Screen>
			<AppBar title={t().notificationsTitle()} onBack={() => router.back()} />
			<Stack gap="sm" style={styles.header}>
				<SwitchRow label={t().notificationsUnreadOnly()} value={unreadOnly} onChange={setUnreadOnly} />
				<AppButton
					label={t().notificationsMarkAllRead()}
					variant="ghost"
					style={styles.markAllButton}
					disabled={markAllRead.isPending}
					onPress={() => markAllRead.mutate()}
				/>
			</Stack>
			<QueryState
				loading={query.isPending}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={Bell}
				emptyTitle={t().notificationsEmpty()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<FlashList
					data={items}
					renderItem={renderItem}
					keyExtractor={(item) => item.id}
					contentContainerStyle={styles.list}
					onEndReachedThreshold={0.5}
					onEndReached={() => {
						if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
					}}
					ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={styles.footer} /> : null}
				/>
			</QueryState>
		</Screen>
	);
}
