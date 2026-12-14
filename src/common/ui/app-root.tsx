import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, usePathname } from "expo-router";
import { preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { enableFreeze } from "react-native-screens";
import { queryClient } from "@/common/api/queries/query-client";
import { refetchAppUpdate } from "@/common/features/app-update/use-app-update";
import { useRealtime } from "@/common/features/realtime/use-realtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { useAppRevalidation } from "@/common/features/session/use-app-revalidation";
import { SplashHost } from "@/common/features/splash/splash-overlay";
import { installArrayPolyfills } from "@/common/lib/array-polyfills";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import {
	canAccessProtectedRoutes,
	hrefWithReturnTo,
	protectedScreenNames,
	type RouteSurface,
	safeReturnTo,
} from "@/common/lib/route-manifest";
import { ThemeProvider, useTheme } from "@/common/lib/theme-context";

const styles = StyleSheet.create({
	flex: {
		flex: 1,
		backgroundColor: "#0A0A0A",
	},
});

installArrayPolyfills();
enableFreeze(true);
detach(preventAutoHideAsync());
detach(useSessionStore.getState().hydrate());

const FOREGROUND_CHECK_INTERVAL_MS = 5 * 60_000;
let lastForegroundCheck = Date.now();

function UpdateRuntime(): null {
	useEffect(() => {
		const subscription = AppState.addEventListener("change", (state) => {
			if (state !== "active") return;
			const now = Date.now();
			if (now - lastForegroundCheck < FOREGROUND_CHECK_INTERVAL_MS) return;
			lastForegroundCheck = now;
			refetchAppUpdate();
		});
		return () => subscription.remove();
	}, []);
	return null;
}

interface AppRootProps {
	children: ReactNode;
}

/** Providers, fonts, session hydration and splash shared by every surface. */
export function AppRoot({ children }: AppRootProps) {
	const hydrated = useSessionStore((state) => state.hydrated);
	const ready = hydrated;
	useRealtime();

	return (
		<View style={styles.flex}>
			{ready ? (
				<ThemeProvider>
					<GestureHandlerRootView style={styles.flex}>
						<SafeAreaProvider initialMetrics={initialWindowMetrics}>
							<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
						</SafeAreaProvider>
					</GestureHandlerRootView>
				</ThemeProvider>
			) : null}
			<SplashHost ready={ready} />
		</View>
	);
}

interface AppStackProps {
	extras?: ReactNode;
	surface: RouteSurface;
}

/** The root stack plus the runtime pieces every surface needs. Protected screens never mount while signed out; the guard redirects to the start screen carrying the attempted pathname as `returnTo`. */
export function AppStack({ extras, surface }: AppStackProps) {
	const { colors, scheme } = useTheme();
	useAppRevalidation();
	const status = useSessionStore((state) => state.status);
	const pathname = usePathname();
	const accessible = canAccessProtectedRoutes(surface, status);
	const redirectTo = hrefWithReturnTo("/", safeReturnTo(pathname, surface));

	return (
		<>
			<StatusBar style={scheme === "dark" ? "light" : "dark"} />
			<Stack
				screenOptions={{
					headerShown: false,
					animation: isTvBuild ? "none" : "fade",
					freezeOnBlur: true,
					contentStyle: { backgroundColor: colors.background },
				}}
			>
				<Stack.Protected guard={accessible} redirectTo={redirectTo}>
					{protectedScreenNames(surface).map((name) => (
						<Stack.Screen key={name} name={name} />
					))}
				</Stack.Protected>
			</Stack>
			<UpdateRuntime />
			{extras}
		</>
	);
}
