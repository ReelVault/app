import { Slot, usePathname, useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

import { useSessionStore } from "@/common/features/session/session-store";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { canAccessProtectedRoutes, firstVisiblePrimaryPathname, isPathnameVisible } from "@/common/lib/route-manifest";
import { tvColors } from "@/platforms/tv/ui/tokens";

export default function TvMainLayout() {
	const status = useSessionStore((state) => state.status);
	const hydrated = useSessionStore((state) => state.hydrated);
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const pathname = usePathname();
	const router = useRouter();
	const { navigation } = useMeNavigation();
	const accessible = canAccessProtectedRoutes(status);
	// Each (main) route is gated individually, like the phone tabs: a route the
	// server does not offer never mounts and redirects to the first offered
	// primary route instead of "/" so the start redirect cannot bounce back.
	const hiddenRoute = accessible && !isPathnameVisible("tv", pathname, navigation);
	const hiddenRouteRedirect = firstVisiblePrimaryPathname("tv", navigation) ?? "/";

	useEffect(() => {
		if (!hydrated) return;
		// Degraded availability stays in the main area: cached queries render, mutations gate themselves off.
		if (identity !== "ready" || expiry !== "valid") router.replace("/");
		else if (hiddenRoute) router.replace(hiddenRouteRedirect);
	}, [hydrated, identity, expiry, router, hiddenRoute, hiddenRouteRedirect]);

	return <View style={{ flex: 1, backgroundColor: tvColors.background }}>{hiddenRoute ? null : <Slot />}</View>;
}
