import { Tabs, useRouter } from "expo-router";
import House from "lucide-react-native/icons/house";
import ListChecks from "lucide-react-native/icons/list-checks";
import Search from "lucide-react-native/icons/search";
import { type ReactNode, useEffect } from "react";
import type { ColorValue } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { useUnreadNotificationCount } from "@/features/notifications/hooks";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { fontFamily } from "@/lib/fonts";
import { iconSize, layout, overlay, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const TAB_ICONS = {
	home: House,
	search: Search,
	watchlist: ListChecks,
} as const;

type TabName = keyof typeof TAB_ICONS | "profile";

function formatUnreadBadge(count: number | undefined): string | undefined {
	if (count === undefined || count <= 0) return undefined;
	return count > 99 ? "99+" : String(count);
}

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

	useEffect(() => {
		if (status === "boot") return;
		if (status !== "ready" && status !== "serverUnreachable") router.replace("/");
	}, [status, router]);

	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				sceneStyle: { backgroundColor: colors.background },
				tabBarStyle: {
					backgroundColor: colors.surface,
					borderTopColor: colors.border,
					height: layout.tabBarHeight,
					paddingTop: spacing.sm,
					paddingBottom: spacing.sm,
				},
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
					tabBarBadgeStyle: { backgroundColor: colors.danger, color: overlay.white },
				}}
			/>
		</Tabs>
	);
}
