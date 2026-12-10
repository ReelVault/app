import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { queryClient } from "@/client/queries/query-client";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { ToastHost } from "@/components/ui/toast";
import { UpdateBanner } from "@/components/ui/update-banner";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { DeviceNotificationHost } from "@/features/notifications/device/notification-host";
import { useRealtime } from "@/features/realtime/use-realtime";
import { useSessionStore } from "@/features/session/session-store";
import { useAppRevalidation } from "@/features/session/use-app-revalidation";
import { SplashHost } from "@/features/splash/splash-overlay";
import { installArrayPolyfills } from "@/lib/array-polyfills";
import { isTvBuild } from "@/lib/build-variant";
import { detach } from "@/lib/detach";
import { fontAssets } from "@/lib/fonts";
import { ThemeProvider, useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	flex: {
		flex: 1,
		backgroundColor: "#0A0A0A",
	},
});

installArrayPolyfills();

detach(preventAutoHideAsync());

export default function RootLayout() {
	const hydrated = useSessionStore((state) => state.hydrated);
	const [fontsLoaded] = useFonts(fontAssets);
	const ready = hydrated && fontsLoaded;
	useRealtime();

	useEffect(() => {
		detach(useSessionStore.getState().hydrate());
	}, []);

	return (
		<View style={styles.flex}>
			{ready ? (
				<ThemeProvider>
					<GestureHandlerRootView style={styles.flex}>
						<SafeAreaProvider>
							<QueryClientProvider client={queryClient}>
								<ThemedRoot />
							</QueryClientProvider>
						</SafeAreaProvider>
					</GestureHandlerRootView>
				</ThemeProvider>
			) : null}
			<SplashHost ready={ready} />
		</View>
	);
}

const FOREGROUND_CHECK_INTERVAL_MS = 5 * 60_000;
let lastForegroundCheck = Date.now();

function UpdateRuntime(): null {
	const { refetch } = useAppUpdate();
	useEffect(() => {
		const subscription = AppState.addEventListener("change", (state) => {
			if (state !== "active") return;
			const now = Date.now();
			if (now - lastForegroundCheck < FOREGROUND_CHECK_INTERVAL_MS) return;
			lastForegroundCheck = now;
			refetch();
		});
		return () => subscription.remove();
	}, [refetch]);
	return null;
}

function ThemedRoot() {
	const { colors, scheme } = useTheme();
	useAppRevalidation();
	return (
		<>
			<StatusBar style={scheme === "dark" ? "light" : "dark"} />
			<Stack
				screenOptions={{
					headerShown: false,
					animation: isTvBuild ? "none" : "fade",
					contentStyle: { backgroundColor: colors.background },
				}}
			/>
			<OfflineBanner />
			{isTvBuild ? null : <UpdateBanner />}
			<UpdateRuntime />
			<DeviceNotificationHost />
			<ToastHost />
		</>
	);
}
