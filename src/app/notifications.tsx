import type { Notification } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import Bell from "lucide-react-native/icons/bell";
import Film from "lucide-react-native/icons/film";
import Info from "lucide-react-native/icons/info";
import Trash2 from "lucide-react-native/icons/trash-2";
import type { ReactElement } from "react";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SwitchRow } from "@/components/ui/settings-controls";
import { SkeletonGrid } from "@/components/ui/skeleton";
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
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.sm,
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.md,
	},
	filter: {
		flex: 1,
	},
	markAllButton: {
		minHeight: 40,
		paddingHorizontal: spacing.md,
	},
	list: {
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xxl,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
		padding: spacing.md,
		minHeight: 72,
		borderRadius: radius.md,
		marginBottom: spacing.sm,
	},
	content: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
	},
	pressed: {
		opacity: 0.7,
	},
	iconBox: {
		width: 40,
		height: 40,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
	},
	body: {
		flex: 1,
		gap: spacing.xs,
	},
	titleRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.sm,
	},
	title: {
		flex: 1,
	},
	unreadDot: {
		width: 8,
		height: 8,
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
		width: 40,
		height: 40,
		alignItems: "center",
		justifyContent: "center",
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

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
	const markRead = useMarkNotificationRead();
	const markAllRead = useMarkAllNotificationsRead();
	const remove = useDeleteNotification();
	const items = (query.data?.pages ?? []).flatMap((page) => page.data);

	const renderItem = ({ item }: { item: Notification }): ReactElement => {
		const Icon = iconForType(item.type);
		const title = translateNotificationText(item.title, messages);
		return (
			<View style={[styles.row, { backgroundColor: item.readAt === null ? colors.surface : colors.background }]}>
				<AppPressable
					style={({ pressed }) => [styles.content, pressed && styles.pressed]}
					accessibilityRole="button"
					accessibilityLabel={title}
					onPress={() => {
						if (item.readAt === null) markRead.mutate(item.id);
					}}
				>
					<View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
						<Icon size={iconSize.md} color={colors.textMuted} />
					</View>
					<View style={styles.body}>
						<View style={styles.titleRow}>
							<AppText variant="body" numberOfLines={1} style={styles.title}>
								{title}
							</AppText>
							{item.readAt === null ? <View style={[styles.unreadDot, { backgroundColor: colors.accent }]} /> : null}
						</View>
						{item.message ? (
							<AppText variant="label" color={colors.textMuted} numberOfLines={2}>
								{translateNotificationText(item.message, messages)}
							</AppText>
						) : null}
					</View>
				</AppPressable>
				<View style={styles.meta}>
					<AppText variant="caption" color={colors.textMuted} style={styles.date}>
						{new Date(item.createdAt).toLocaleDateString()}
					</AppText>
					<AppPressable
						style={styles.deleteButton}
						hitSlop={8}
						accessibilityRole="button"
						accessibilityLabel={t().notificationsDelete()}
						onPress={() => remove.mutate(item.id)}
					>
						<Trash2 size={iconSize.md} color={colors.textMuted} />
					</AppPressable>
				</View>
			</View>
		);
	};

	return (
		<Screen>
			<AppBar title={t().notificationsTitle()} onBack={() => router.back()} />
			<View style={styles.header}>
				<View style={styles.filter}>
					<SwitchRow label={t().notificationsUnreadOnly()} value={unreadOnly} onChange={setUnreadOnly} />
				</View>
				<AppButton
					label={t().notificationsMarkAllRead()}
					variant="ghost"
					style={styles.markAllButton}
					disabled={markAllRead.isPending}
					onPress={() => markAllRead.mutate()}
				/>
			</View>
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
