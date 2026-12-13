import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { useSessionStore } from "@/common/features/session/session-store";
import { useTheme } from "@/common/lib/theme-context";

/** Keeps each tab's state alive; the visible bar is `PhoneTabBar` in the root layout, so it also shows on detail screens. */
export default function MainLayout() {
	const status = useSessionStore((state) => state.status);
	const router = useRouter();
	const { colors } = useTheme();

	useEffect(() => {
		if (status === "boot") return;
		if (status !== "ready" && status !== "serverUnreachable") router.replace("/");
	}, [status, router]);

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
