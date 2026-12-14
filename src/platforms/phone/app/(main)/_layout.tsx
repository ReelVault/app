import { Tabs, usePathname } from "expo-router";
import { useSessionStore } from "@/common/features/session/session-store";
import { canAccessProtectedRoutes, hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";
import { useTheme } from "@/common/lib/theme-context";

/** Keeps each tab's state alive; the visible bar is `PhoneTabBar` in the root layout, so it also shows on detail screens. */
export default function MainLayout() {
	const status = useSessionStore((state) => state.status);
	const pathname = usePathname();
	const { colors } = useTheme();
	const accessible = canAccessProtectedRoutes("phone", status);

	return (
		<Tabs
			tabBar={() => null}
			screenOptions={{ headerShown: false, freezeOnBlur: true, sceneStyle: { backgroundColor: colors.background } }}
		>
			<Tabs.Protected guard={accessible} redirectTo={hrefWithReturnTo("/", safeReturnTo(pathname, "phone"))}>
				<Tabs.Screen name="home" />
				<Tabs.Screen name="search" />
				<Tabs.Screen name="watchlist" />
				<Tabs.Screen name="profile" />
			</Tabs.Protected>
		</Tabs>
	);
}
