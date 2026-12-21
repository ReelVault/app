import { Tabs, usePathname, useRouter } from "expo-router";
import { useEffect } from "react";

import { useSessionStore } from "@/common/features/session/session-store";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import {
	canAccessProtectedRoutes,
	firstVisiblePrimaryPathname,
	hrefWithReturnTo,
	isRouteVisible,
	safeReturnTo,
} from "@/common/lib/route-manifest";
import { useTheme } from "@/common/lib/theme-context";

/** Keeps each tab's state alive; the visible bar is `PhoneTabBar` in the root layout, so it also shows on detail screens. */
export default function MainLayout() {
	const status = useSessionStore((state) => state.status);
	const hydrated = useSessionStore((state) => state.hydrated);
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const pathname = usePathname();
	const router = useRouter();
	const { colors } = useTheme();
	const { navigation } = useMeNavigation();
	const accessible = canAccessProtectedRoutes(status);
	const tabVisible = (name: string): boolean => accessible && isRouteVisible("phone", `(main)/${name}`, navigation);
	const hiddenTabRedirect = firstVisiblePrimaryPathname("phone", navigation) ?? "/";
	const tabRedirectTo = accessible ? hiddenTabRedirect : hrefWithReturnTo("/", safeReturnTo(pathname, "phone", navigation));

	useEffect(() => {
		if (!hydrated) return;
		// Degraded availability stays in the main tabs: cached queries render, mutations gate themselves off.
		if (identity !== "ready" || expiry !== "valid") router.replace("/");
	}, [hydrated, identity, expiry, router]);

	return (
		<Tabs
			tabBar={() => null}
			screenOptions={{ headerShown: false, freezeOnBlur: true, sceneStyle: { backgroundColor: colors.background } }}
		>
			{/* A tab the server does not offer redirects to the first offered primary
			    route, so the start redirect cannot bounce back onto it. */}
			<Tabs.Protected guard={tabVisible("home")} redirectTo={tabRedirectTo}>
				<Tabs.Screen name="home" />
			</Tabs.Protected>
			<Tabs.Protected guard={tabVisible("search")} redirectTo={tabRedirectTo}>
				<Tabs.Screen name="search" />
			</Tabs.Protected>
			<Tabs.Protected guard={tabVisible("watchlist")} redirectTo={tabRedirectTo}>
				<Tabs.Screen name="watchlist" />
			</Tabs.Protected>
			<Tabs.Protected guard={tabVisible("profile")} redirectTo={tabRedirectTo}>
				<Tabs.Screen name="profile" />
			</Tabs.Protected>
		</Tabs>
	);
}
