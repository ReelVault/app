import { useRouter } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import CloudDownload from "lucide-react-native/icons/cloud-download";
import Download from "lucide-react-native/icons/download";
import History from "lucide-react-native/icons/history";
import LogOut from "lucide-react-native/icons/log-out";
import Settings from "lucide-react-native/icons/settings";
import Users from "lucide-react-native/icons/users";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { useUnreadDownloadCount, useUnreadNotificationCount } from "@/features/notifications/hooks";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { TvAvatar } from "@/tv/ui/tv-avatar";
import { TvListRow } from "@/tv/ui/tv-list-row";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const AVATAR_SIZE = 160;
const HEADER_WIDTH = 300;

export default function TvProfileScreen() {
	const router = useRouter();
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const logout = useSessionStore((state) => state.logout);
	const { update } = useAppUpdate();
	const { data: unreadCount } = useUnreadNotificationCount();
	const { data: unreadDownloads } = useUnreadDownloadCount();
	const [confirmVisible, setConfirmVisible] = useState(false);

	const performLogout = async (): Promise<void> => {
		await logout();
		setConfirmVisible(false);
	};

	const menu = [
		{
			key: "notifications",
			label: t().notificationsTitle(),
			icon: Bell,
			path: "/notifications",
			value: unreadCount && unreadCount.count > 0 ? t().notificationsUnreadCount(unreadCount.count) : undefined,
		},
		{
			key: "updates",
			label: t().updatesEntry(),
			icon: Download,
			path: "/updates",
			value: update !== undefined ? t().updatesAvailableBadge(update.version) : undefined,
		},
		{ key: "history", label: t().settingsHistory(), icon: History, path: "/history", value: undefined },
		{
			key: "downloads",
			label: t().downloadsTitle(),
			icon: CloudDownload,
			path: "/downloads",
			value: unreadDownloads && unreadDownloads > 0 ? t().downloadsUnreadCount(unreadDownloads) : undefined,
		},
		{ key: "settings", label: t().settingsTitle(), icon: Settings, path: "/settings", value: undefined },
		{ key: "switch", label: t().switchProfileButton(), icon: Users, path: "/auth/profiles", value: undefined },
	];

	return (
		<View
			style={{
				flex: 1,
				flexDirection: "row",
				gap: 64,
				paddingTop: tvMetrics.safeTop,
				paddingBottom: tvMetrics.safeBottom,
				paddingLeft: tvMetrics.contentX,
				paddingRight: tvMetrics.safeX,
				backgroundColor: tvColors.background,
			}}
		>
			<View style={{ width: HEADER_WIDTH, gap: 10, justifyContent: "center" }}>
				<TvAvatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={activeProfile?.name ?? "?"} size={AVATAR_SIZE} />
				<TvText variant="title">{activeProfile?.name ?? "—"}</TvText>
				{activeProfile?.policy.name ? (
					<TvText variant="label" color={tvColors.accent}>
						{activeProfile.policy.name}
					</TvText>
				) : null}
				<TvText variant="caption">{user?.email ?? ""}</TvText>
				{serverUrl ? <TvText variant="caption">{t().serverLabel(serverUrl)}</TvText> : null}
			</View>
			<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, justifyContent: "center", paddingVertical: 8 }}>
				{confirmVisible ? (
					<TvConfirmPanel
						title={t().logoutConfirmTitle()}
						message={t().logoutConfirmMessage()}
						confirmLabel={t().logoutButton()}
						cancelLabel={t().confirmCancel()}
						onConfirm={() => detach(performLogout())}
						onCancel={() => setConfirmVisible(false)}
					/>
				) : (
					<>
						{menu.map((item) => (
							<TvListRow key={item.key} icon={item.icon} label={item.label} value={item.value} onPress={() => router.push(item.path)} />
						))}
						<TvListRow icon={LogOut} label={t().logoutButton()} destructive onPress={() => setConfirmVisible(true)} />
					</>
				)}
			</ScrollView>
		</View>
	);
}
