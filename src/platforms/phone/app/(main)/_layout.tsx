import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { useSessionStore } from "@/common/features/session/session-store";
import { useTheme } from "@/common/lib/theme-context";

/** Keeps each tab's state alive; the visible bar is `PhoneTabBar` in the root layout, so it also shows on detail screens. */
export default function MainLayout() {
	const hydrated = useSessionStore((state) => state.hydrated);
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const router = useRouter();
	const { colors } = useTheme();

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
			<Tabs.Screen name="home" />
			<Tabs.Screen name="search" />
			<Tabs.Screen name="watchlist" />
			<Tabs.Screen name="profile" />
		</Tabs>
	);
}
