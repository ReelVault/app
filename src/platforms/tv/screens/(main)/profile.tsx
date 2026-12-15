import { useRouter } from "expo-router";
import Activity from "lucide-react-native/icons/activity";
import Bell from "lucide-react-native/icons/bell";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import CloudDownload from "lucide-react-native/icons/cloud-download";
import Download from "lucide-react-native/icons/download";
import History from "lucide-react-native/icons/history";
import ListVideo from "lucide-react-native/icons/list-video";
import LogOut from "lucide-react-native/icons/log-out";
import Settings from "lucide-react-native/icons/settings";
import Users from "lucide-react-native/icons/users";
import { ScrollView, View } from "react-native";
import { useAppUpdate } from "@/common/features/app-update/use-app-update";
import { useUnreadDownloadCount, useUnreadNotificationCount } from "@/common/features/notifications/hooks";
import { useLogoutConfirm } from "@/common/features/session/use-logout-confirm";
import { useProfileIdentity } from "@/common/features/session/use-profile-identity";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { t } from "@/common/i18n/messages";
import { isRouteVisible } from "@/common/lib/route-manifest";
import { tvBleed, tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvAvatar } from "@/platforms/tv/ui/tv-avatar";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";

const AVATAR_SIZE = 160;
const HEADER_WIDTH = 300;

export default function TvProfileScreen() {
	const router = useRouter();
	const identity = useProfileIdentity();
	const logoutConfirm = useLogoutConfirm();
	const { update } = useAppUpdate();
	const { data: unreadCount } = useUnreadNotificationCount();
	const { data: unreadDownloads } = useUnreadDownloadCount();
	const { navigation } = useMeNavigation();
	const downloadsVisible = isRouteVisible("tv", "downloads", navigation);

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
		{ key: "playlists", label: t().playlistsTitle(), icon: ListVideo, path: "/playlists", value: undefined },
		{ key: "companies", label: t().companiesTitle(), icon: Clapperboard, path: "/companies", value: undefined },
		{ key: "insights", label: t().insightsTitle(), icon: Activity, path: "/insights", value: undefined },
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
				<TvAvatar uri={identity.avatarUri} name={identity.avatarName} size={AVATAR_SIZE} />
				<TvText variant="title">{identity.displayName}</TvText>
				{identity.policyName ? (
					<TvText variant="label" color={tvColors.accent}>
						{identity.policyName}
					</TvText>
				) : null}
				<TvText variant="caption">{identity.email}</TvText>
				{identity.serverLabel ? <TvText variant="caption">{identity.serverLabel}</TvText> : null}
			</View>
			<ScrollView style={[{ flex: 1 }, tvBleed.outer]} contentContainerStyle={[tvBleed.inner, { gap: 10, justifyContent: "center" }]}>
				{menu
					.filter((item) => item.key !== "downloads" || downloadsVisible)
					.map((item) => (
						<TvListRow key={item.key} icon={item.icon} label={item.label} value={item.value} onPress={() => router.push(item.path)} />
					))}
				<TvListRow icon={LogOut} label={t().logoutButton()} destructive onPress={logoutConfirm.request} />
			</ScrollView>
			{logoutConfirm.visible ? (
				<TvConfirmDialog
					title={t().logoutConfirmTitle()}
					message={t().logoutConfirmMessage()}
					confirmLabel={t().logoutButton()}
					cancelLabel={t().confirmCancel()}
					onConfirm={logoutConfirm.confirm}
					onCancel={logoutConfirm.cancel}
				/>
			) : null}
		</View>
	);
}
