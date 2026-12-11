import { Tabs, useRouter } from "expo-router";
import House from "lucide-react-native/icons/house";
import ListChecks from "lucide-react-native/icons/list-checks";
import Search from "lucide-react-native/icons/search";
import { type ReactNode, useEffect } from "react";
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUnreadNotificationCount } from "@/common/features/notifications/hooks";
import { formatUnreadBadge } from "@/common/features/notifications/unread-badge";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { fontFamily } from "@/common/lib/fonts";
import { iconSize, layout, overlay, radius, spacing, typography } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { Avatar } from "@/platforms/phone/ui/avatar";

const TAB_BAR_FLOAT_MARGIN = 12;
const TAB_BAR_SIDE_MARGIN = spacing.md;

const TAB_ICONS = {
	home: House,
	search: Search,
	watchlist: ListChecks,
} as const;

type TabName = keyof typeof TAB_ICONS | "profile";

function TabIcon({ name, color }: { name: keyof typeof TAB_ICONS; color: ColorValue }): ReactNode {
	const Icon = TAB_ICONS[name];
	return <Icon size={iconSize.lg} color={color} />;
}

function ProfileTabIcon(): ReactNode {
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	return <Avatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={activeProfile?.name ?? "?"} size={24} />;
}

const TAB_ICON_RENDERERS: Record<TabName, (props: { color: ColorValue }) => ReactNode> = {
	home: ({ color }) => <TabIcon name="home" color={color} />,
	search: ({ color }) => <TabIcon name="search" color={color} />,
	watchlist: ({ color }) => <TabIcon name="watchlist" color={color} />,
	profile: () => <ProfileTabIcon />,
};

const tabScreen = (name: TabName, title: string): ReactNode => (
	<Tabs.Screen
		name={name}
		options={{
			title,
			tabBarIcon: TAB_ICON_RENDERERS[name],
		}}
	/>
);

export default function MainLayout() {
	const status = useSessionStore((state) => state.status);
	const router = useRouter();
	const { colors } = useTheme();
	const { data: unreadCount } = useUnreadNotificationCount(status === "ready");
	const insets = useSafeAreaInsets();
	const tabBarBottom = insets.bottom + TAB_BAR_FLOAT_MARGIN;
	const tabBarFootprint = layout.tabBarHeight + tabBarBottom;

	useEffect(() => {
		if (status === "boot") return;
		if (status !== "ready" && status !== "serverUnreachable") router.replace("/");
	}, [status, router]);

	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				sceneStyle: { backgroundColor: colors.background, paddingBottom: tabBarFootprint },
				tabBarStyle: {
					position: "absolute",
					left: TAB_BAR_SIDE_MARGIN,
					right: TAB_BAR_SIDE_MARGIN,
					bottom: tabBarBottom,
					height: layout.tabBarHeight,
					borderRadius: radius.lg,
					borderWidth: layout.hairline,
					borderColor: colors.border,
					backgroundColor: colors.surface,
					paddingTop: 0,
					paddingBottom: 0,
				},
				tabBarItemStyle: { justifyContent: "center", paddingVertical: 0 },
				tabBarActiveTintColor: colors.accent,
				tabBarInactiveTintColor: colors.tabInactive,
				tabBarAllowFontScaling: false,
				tabBarLabelStyle: { fontSize: typography.caption, fontFamily: fontFamily.label },
			}}
		>
			{tabScreen("home", t().tabHome())}
			{tabScreen("search", t().tabSearch())}
			{tabScreen("watchlist", t().tabMyList())}
			<Tabs.Screen
				name="profile"
				options={{
					title: t().tabProfile(),
					tabBarIcon: TAB_ICON_RENDERERS.profile,
					tabBarBadge: formatUnreadBadge(unreadCount?.count),
					tabBarBadgeStyle: {
						backgroundColor: colors.danger,
						color: overlay.white,
						fontSize: 10,
						lineHeight: 15,
						height: 16,
						minWidth: 16,
						borderRadius: 8,
					},
				}}
			/>
		</Tabs>
	);
}
