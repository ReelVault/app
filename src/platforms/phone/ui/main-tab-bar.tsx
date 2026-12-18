import { usePathname, useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import House from "lucide-react-native/icons/house";
import ListChecks from "lucide-react-native/icons/list-checks";
import Search from "lucide-react-native/icons/search";
import { createContext, type ReactNode, useContext } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUnreadNotificationCount } from "@/common/features/notifications/hooks";
import { formatUnreadBadge } from "@/common/features/notifications/unread-badge";
import { useSessionStore } from "@/common/features/session/session-store";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { fontFamily } from "@/common/lib/fonts";
import { isRouteVisible, pathnameForRouteKey, routeMetaForPathname } from "@/common/lib/route-manifest";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { iconSize, layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

const FLOAT_MARGIN = 12;
const BADGE_SIZE = 16;
const AVATAR_SIZE = 24;
type TabKey = "home" | "search" | "watchlist" | "profile";

const TAB_MANIFEST_KEYS: Record<TabKey, string> = {
	home: "(main)/home",
	search: "(main)/search",
	watchlist: "(main)/watchlist",
	profile: "(main)/profile",
};

const TAB_ROUTES: Record<TabKey, string> = {
	home: pathnameForRouteKey(TAB_MANIFEST_KEYS.home),
	search: pathnameForRouteKey(TAB_MANIFEST_KEYS.search),
	watchlist: pathnameForRouteKey(TAB_MANIFEST_KEYS.watchlist),
	profile: pathnameForRouteKey(TAB_MANIFEST_KEYS.profile),
};

const ICONS: Record<Exclude<TabKey, "profile">, LucideIcon> = { home: House, search: Search, watchlist: ListChecks };

const styles = StyleSheet.create({
	bar: {
		flexDirection: "row",
		height: layout.tabBarHeight,
		marginHorizontal: spacing.md,
		borderRadius: radius.lg,
		borderWidth: layout.hairline,
	},
	item: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 2,
		borderRadius: radius.lg,
	},
	label: {
		fontSize: typography.caption,
		fontFamily: fontFamily.label,
	},
	badge: {
		position: "absolute",
		top: -4,
		right: -10,
		minWidth: BADGE_SIZE,
		height: BADGE_SIZE,
		borderRadius: BADGE_SIZE / 2,
		paddingHorizontal: 3,
		alignItems: "center",
		justifyContent: "center",
	},
	badgeText: {
		color: overlay.white,
		fontSize: 10,
		lineHeight: 15,
	},
});

const TabBarVisibleContext = createContext(false);

/** True while the persistent tab bar is on screen, so screens can skip the bottom safe-area inset it already covers. */
export function useTabBarVisible(): boolean {
	return useContext(TabBarVisibleContext);
}

export function TabBarVisibilityProvider({ visible, children }: { visible: boolean; children: ReactNode }) {
	return <TabBarVisibleContext.Provider value={visible}>{children}</TabBarVisibleContext.Provider>;
}

/** The tab bar stays on every screen the manifest gives the "tabs" chrome. */
export function useTabBarShown(): boolean {
	const status = useSessionStore((state) => state.status);
	const pathname = usePathname();
	return (status === "ready" || status === "serverUnreachable") && routeMetaForPathname("phone", pathname)?.chrome === "tabs";
}

function TabItem({
	tab,
	label,
	active,
	children,
	badge,
}: {
	tab: TabKey;
	label: string;
	active: boolean;
	children: ReactNode;
	badge?: string;
}) {
	const router = useRouter();
	const { colors } = useTheme();
	return (
		<AppPressable
			style={styles.item}
			accessibilityRole="button"
			accessibilityState={{ selected: active }}
			accessibilityLabel={label}
			onPress={() => router.navigate(TAB_ROUTES[tab])}
		>
			<View>
				{children}
				{badge !== undefined ? (
					<View style={[styles.badge, { backgroundColor: colors.danger }]}>
						<AppText variant="caption" style={styles.badgeText}>
							{badge}
						</AppText>
					</View>
				) : null}
			</View>
			<AppText variant="caption" allowFontScaling={false} color={active ? colors.accent : colors.tabInactive} style={styles.label}>
				{label}
			</AppText>
		</AppPressable>
	);
}

export function PhoneTabBar() {
	const pathname = usePathname();
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const status = useSessionStore((state) => state.status);
	const { navigation } = useMeNavigation();
	const tabVisible = (tab: TabKey): boolean => isRouteVisible("phone", TAB_MANIFEST_KEYS[tab], navigation);
	const { data: unreadCount } = useUnreadNotificationCount(status === "ready");
	const tint = (tab: TabKey) => (pathname === TAB_ROUTES[tab] ? colors.accent : colors.tabInactive);
	const labels: Record<TabKey, string> = {
		home: t().tabHome(),
		search: t().tabSearch(),
		watchlist: t().tabMyList(),
		profile: t().tabProfile(),
	};
	const iconTab = (tab: Exclude<TabKey, "profile">) => {
		const Icon = ICONS[tab];
		return (
			<TabItem key={tab} tab={tab} label={labels[tab]} active={pathname === TAB_ROUTES[tab]}>
				<Icon size={iconSize.lg} color={tint(tab)} />
			</TabItem>
		);
	};

	return (
		<View style={{ paddingBottom: insets.bottom + FLOAT_MARGIN, paddingTop: FLOAT_MARGIN / 2, backgroundColor: colors.background }}>
			<View style={[styles.bar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
				{tabVisible("home") ? iconTab("home") : null}
				{tabVisible("search") ? iconTab("search") : null}
				{tabVisible("watchlist") ? iconTab("watchlist") : null}
				{tabVisible("profile") ? (
					<TabItem
						tab="profile"
						label={labels.profile}
						active={pathname === TAB_ROUTES.profile}
						badge={formatUnreadBadge(unreadCount?.count)}
					>
						<Avatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={activeProfile?.name ?? "?"} size={AVATAR_SIZE} />
					</TabItem>
				) : null}
			</View>
		</View>
	);
}
