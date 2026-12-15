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
import ListVideo from "lucide-react-native/icons/list-video";
import LogOut from "lucide-react-native/icons/log-out";
import QrCode from "lucide-react-native/icons/qr-code";
import Server from "lucide-react-native/icons/server";
import Settings from "lucide-react-native/icons/settings";
import Shield from "lucide-react-native/icons/shield";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useUnreadDownloadCount, useUnreadNotificationCount } from "@/common/features/notifications/hooks";
import { formatUnreadBadge } from "@/common/features/notifications/unread-badge";
import { useSessionStore } from "@/common/features/session/session-store";
import { useLogoutConfirm } from "@/common/features/session/use-logout-confirm";
import { useProfileIdentity } from "@/common/features/session/use-profile-identity";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { t } from "@/common/i18n/messages";
import { isPathnameVisible } from "@/common/lib/route-manifest";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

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
	const identity = useProfileIdentity();
	const logoutConfirm = useLogoutConfirm();
	const status = useSessionStore((state) => state.status);
	const unreadNotifications = useUnreadNotificationCount(status === "ready");
	const notificationsBadge = formatUnreadBadge(unreadNotifications.data?.count);
	const unreadDownloads = useUnreadDownloadCount(status === "ready");
	const downloadsBadge = formatUnreadBadge(unreadDownloads.data);
	const { navigation } = useMeNavigation();
	// Device links follow the server's navigation offer (downloads/remote hide per profile policy).
	const deviceLinkVisible = (path: string): boolean =>
		path !== "/downloads" && path !== "/remote" ? true : isPathnameVisible("phone", path, navigation);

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
				{ label: t().playlistsTitle(), icon: <ListVideo size={iconSize.md} color={colors.textPrimary} />, path: "/playlists" },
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
					<Avatar uri={identity.avatarUri} name={identity.avatarName} size={72} />
					<Stack gap="xs" style={styles.info}>
						<AppText variant="title">{identity.displayName}</AppText>
						{identity.policyName ? (
							<AppText variant="caption" color={colors.accent}>
								{identity.policyName}
							</AppText>
						) : null}
						<AppText variant="caption">{identity.email}</AppText>
						<AppText variant="caption">{identity.serverLabel}</AppText>
					</Stack>
				</View>
				{sections.map((section) => {
					const items = section.items.filter((item) => deviceLinkVisible(item.path));
					if (items.length === 0) return null;
					return (
						<View key={section.title} style={styles.menu}>
							<AppText variant="label" color={colors.textMuted}>
								{section.title}
							</AppText>
							{items.map((item) => (
								<MenuRow key={item.path} label={item.label} icon={item.icon} badge={item.badge} onPress={() => router.push(item.path)} />
							))}
						</View>
					);
				})}
				<View style={styles.menu}>
					<AppButton label={t().switchProfileButton()} variant="ghost" onPress={() => router.push("/auth/profiles")} />
					<AppButton
						label={t().logoutButton()}
						variant="ghost"
						icon={<LogOut size={iconSize.md} color={colors.textPrimary} />}
						loading={logoutConfirm.loggingOut}
						onPress={logoutConfirm.request}
					/>
				</View>
			</View>
			<ConfirmDialog
				visible={logoutConfirm.visible}
				title={t().logoutConfirmTitle()}
				message={t().logoutConfirmMessage()}
				confirmLabel={t().logoutButton()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={logoutConfirm.loggingOut}
				onConfirm={logoutConfirm.confirm}
				onCancel={logoutConfirm.cancel}
			/>
		</Screen>
	);
}
