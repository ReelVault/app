import { useRouter } from "expo-router";
import Activity from "lucide-react-native/icons/activity";
import Bell from "lucide-react-native/icons/bell";
import CalendarClock from "lucide-react-native/icons/calendar-clock";
import Cast from "lucide-react-native/icons/cast";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import CloudDownload from "lucide-react-native/icons/cloud-download";
import Download from "lucide-react-native/icons/download";
import History from "lucide-react-native/icons/history";
import Layers from "lucide-react-native/icons/layers";
import LogOut from "lucide-react-native/icons/log-out";
import QrCode from "lucide-react-native/icons/qr-code";
import Server from "lucide-react-native/icons/server";
import Settings from "lucide-react-native/icons/settings";
import Shield from "lucide-react-native/icons/shield";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { useUnreadDownloadCount, useUnreadNotificationCount } from "@/features/notifications/hooks";
import { formatUnreadBadge } from "@/features/notifications/unread-badge";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { iconSize, layout, overlay, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const MENU_BADGE_SIZE = 20;

const styles = StyleSheet.create({
	container: {
		gap: layout.cardGap,
	},
	header: {
		...rowStyle({ gap: "lg", align: "center" }),
	},
	info: {
		flex: 1,
	},
	menu: {
		gap: spacing.md,
	},
	menuButton: {
		width: "100%",
		minHeight: layout.rowMinHeight,
		justifyContent: "flex-start",
		paddingHorizontal: spacing.lg,
	},
	menuBadgeSlot: {
		position: "absolute",
		top: 0,
		bottom: 0,
		right: spacing.lg,
		justifyContent: "center",
	},
	menuBadge: {
		minWidth: MENU_BADGE_SIZE,
		height: MENU_BADGE_SIZE,
		paddingHorizontal: spacing.xs,
		borderRadius: radius.full,
		alignItems: "center",
		justifyContent: "center",
	},
});

function MenuRow({ label, icon, badge, onPress }: { label: string; icon: ReactNode; badge?: string; onPress: () => void }): ReactNode {
	const { colors } = useTheme();
	return (
		<View>
			<AppButton label={label} variant="tonal" icon={icon} onPress={onPress} style={styles.menuButton} />
			{badge !== undefined ? (
				<View pointerEvents="none" style={styles.menuBadgeSlot}>
					<View style={[styles.menuBadge, { backgroundColor: colors.danger }]}>
						<AppText variant="caption" color={overlay.white}>
							{badge}
						</AppText>
					</View>
				</View>
			) : null}
		</View>
	);
}

export default function ProfileScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const logout = useSessionStore((state) => state.logout);
	const status = useSessionStore((state) => state.status);
	const [loggingOut, setLoggingOut] = useState(false);
	const [logoutVisible, setLogoutVisible] = useState(false);
	const unreadNotifications = useUnreadNotificationCount(status === "ready");
	const notificationsBadge = formatUnreadBadge(unreadNotifications.data?.count);
	const unreadDownloads = useUnreadDownloadCount(status === "ready");
	const downloadsBadge = formatUnreadBadge(unreadDownloads.data);

	const sections: Array<{ title: string; items: Array<{ label: string; icon: ReactNode; path: string; badge?: string }> }> = [
		{
			title: t().profileSectionAccount(),
			items: [
				{
					label: t().settingsApproveTvButton(),
					icon: <QrCode size={iconSize.md} color={colors.textPrimary} />,
					path: "/auth/quick-connect-scan",
				},
				{ label: t().settingsTitle(), icon: <Settings size={iconSize.md} color={colors.textPrimary} />, path: "/settings" },
				{ label: t().settingsSecurity(), icon: <Shield size={iconSize.md} color={colors.textPrimary} />, path: "/security" },
				{ label: t().sessionExpiredServers(), icon: <Server size={iconSize.md} color={colors.textPrimary} />, path: "/servers" },
				{
					label: t().notificationsTitle(),
					icon: <Bell size={iconSize.md} color={colors.textPrimary} />,
					path: "/notifications",
					badge: notificationsBadge,
				},
			],
		},
		{
			title: t().profileSectionLibrary(),
			items: [
				{ label: t().settingsHistory(), icon: <History size={iconSize.md} color={colors.textPrimary} />, path: "/history" },
				{ label: t().collectionsTitle(), icon: <Layers size={iconSize.md} color={colors.textPrimary} />, path: "/collections" },
				{ label: t().companiesTitle(), icon: <Clapperboard size={iconSize.md} color={colors.textPrimary} />, path: "/companies" },
				{ label: t().upcomingTitle(), icon: <CalendarClock size={iconSize.md} color={colors.textPrimary} />, path: "/upcoming" },
				{ label: t().insightsTitle(), icon: <Activity size={iconSize.md} color={colors.textPrimary} />, path: "/insights" },
			],
		},
		{
			title: t().profileSectionDevice(),
			items: [
				{
					label: t().downloadsTitle(),
					icon: <CloudDownload size={iconSize.md} color={colors.textPrimary} />,
					path: "/downloads",
					badge: downloadsBadge,
				},
				{ label: t().remoteTitle(), icon: <Cast size={iconSize.md} color={colors.textPrimary} />, path: "/remote" },
				{ label: t().updatesEntry(), icon: <Download size={iconSize.md} color={colors.textPrimary} />, path: "/updates" },
			],
		},
	];

	return (
		<Screen scroll>
			<AppBar title={t().tabProfile()} />
			<View style={styles.container}>
				<View style={styles.header}>
					<Avatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={activeProfile?.name ?? "?"} size={72} />
					<Stack gap="xs" style={styles.info}>
						<AppText variant="title">{activeProfile?.name ?? "—"}</AppText>
						{activeProfile?.policy.name ? (
							<AppText variant="caption" color={colors.accent}>
								{activeProfile.policy.name}
							</AppText>
						) : null}
						<AppText variant="caption">{user?.email ?? ""}</AppText>
						<AppText variant="caption">{serverUrl ? t().serverLabel(serverUrl) : null}</AppText>
					</Stack>
				</View>
				{sections.map((section) => (
					<View key={section.title} style={styles.menu}>
						<AppText variant="label" color={colors.textMuted}>
							{section.title}
						</AppText>
						{section.items.map((item) => (
							<MenuRow key={item.path} label={item.label} icon={item.icon} badge={item.badge} onPress={() => router.push(item.path)} />
						))}
					</View>
				))}
				<View style={styles.menu}>
					<AppButton label={t().switchProfileButton()} variant="ghost" onPress={() => router.push("/auth/profiles")} />
					<AppButton
						label={t().logoutButton()}
						variant="ghost"
						icon={<LogOut size={iconSize.md} color={colors.textPrimary} />}
						loading={loggingOut}
						onPress={() => setLogoutVisible(true)}
					/>
				</View>
			</View>
			<ConfirmDialog
				visible={logoutVisible}
				title={t().logoutConfirmTitle()}
				message={t().logoutConfirmMessage()}
				confirmLabel={t().logoutButton()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={loggingOut}
				onConfirm={() => {
					setLoggingOut(true);
					detach(
						(async () => {
							await logout();
							setLoggingOut(false);
							setLogoutVisible(false);
						})(),
					);
				}}
				onCancel={() => setLogoutVisible(false)}
			/>
		</Screen>
	);
}
