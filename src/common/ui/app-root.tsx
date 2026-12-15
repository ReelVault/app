import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, usePathname } from "expo-router";
import { preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { enableFreeze } from "react-native-screens";
import { normalizeIdentity } from "@/common/api/identity";
import { activateQueryIdentity } from "@/common/api/queries/query-client";
import { sessionController } from "@/common/api/runtime";
import { refetchAppUpdate } from "@/common/features/app-update/use-app-update";
import { useRealtime } from "@/common/features/realtime/use-realtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { useAppRevalidation } from "@/common/features/session/use-app-revalidation";
import { useProfilePreferences } from "@/common/features/settings/hooks";
import { SplashHost } from "@/common/features/splash/splash-overlay";
import { useViewer } from "@/common/features/viewer/use-viewer";
import { installArrayPolyfills } from "@/common/lib/array-polyfills";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import {
	canAccessProtectedRoutes,
	firstVisiblePrimaryPathname,
	hrefWithReturnTo,
	isPathnameVisible,
	isScreenVisible,
	protectedScreenNames,
	type RouteSurface,
	safeReturnTo,
} from "@/common/lib/route-manifest";
import { darkColors } from "@/common/lib/theme";
import { ThemeProvider, useThemeOptional } from "@/common/lib/theme-context";
import { resolveThemeMirrorUpdate } from "@/common/lib/theme-scheme";
import { themeStore } from "@/common/lib/theme-store";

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

/**
 * Mirrors the active profile's server theme preference into the boot store whenever the
 * preferences query resolves, resets it on identity change and clears it without a ready
 * session (logout, expiry), so a previous profile's theme can never leak across profiles.
 */
function ThemePreferenceSync(): null {
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const { data: preferences } = useProfilePreferences();
	const serverPreference = preferences?.theme;
	useEffect(() => {
		const store = themeStore.getState();
		const update = resolveThemeMirrorUpdate({
			sessionActive: identity === "ready" && expiry === "valid",
			activeProfileId,
			storedCookieProfileId: sessionController.currentProfileId,
			storedProfileId: store.profileId,
			serverPreference,
		});
		if (update === undefined) return;
		if (update.profileId === undefined) store.clearPreference();
		else store.setPreference(update.preference, update.profileId);
	}, [identity, expiry, activeProfileId, serverPreference]);
	return null;
}

interface AppRootProps {
	children: ReactNode;
}

/** Providers, fonts, session hydration and splash shared by every surface. */
export function AppRoot({ children }: AppRootProps) {
	const hydrated = useSessionStore((state) => state.hydrated);
	const identityReady = useSessionStore((state) => state.identity === "ready");
	const expiryValid = useSessionStore((state) => state.expiry === "valid");
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const bootProfileId = identityReady && expiryValid ? (activeProfileId ?? sessionController.currentProfileId) : undefined;
	const serverId = useSessionStore((state) => state.serverId);
	const ready = hydrated;
	useRealtime();
	// Activate on every render rather than memoizing on the identity selectors: revoking
	// an expired session drops and recreates the identity's client without changing
	// serverId or activeProfileId, so a memoized provider would keep the dropped client
	// while the registry moves to the fresh one. Activation is idempotent, so the
	// provider client stays stable while the identity does not change.
	const queryClient = activateQueryIdentity(normalizeIdentity({ serverId, profileId: activeProfileId }));

	// TV is always dark and its kit reads tvColors directly, so it mounts no ThemeProvider.
	const shell = (
		<GestureHandlerRootView style={styles.flex}>
			<SafeAreaProvider initialMetrics={initialWindowMetrics}>
				<QueryClientProvider client={queryClient}>
					<ThemePreferenceSync />
					{children}
				</QueryClientProvider>
			</SafeAreaProvider>
		</GestureHandlerRootView>
	);
	let content: ReactNode = null;
	if (ready) {
		if (isTvBuild) content = shell;
		else content = <ThemeProvider profileId={bootProfileId}>{shell}</ThemeProvider>;
	}

	return (
		<View style={styles.flex}>
			{content}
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
	const theme = useThemeOptional();
	const colors = theme?.colors ?? darkColors;
	const scheme = theme?.scheme ?? "dark";
	useAppRevalidation();
	const status = useSessionStore((state) => state.status);
	const pathname = usePathname();
	// The stack guards read the composite viewer: session identity from bootstrap
	// composed with the server's permissions and navigation in one place.
	const { navigation } = useViewer();
	const accessible = canAccessProtectedRoutes(status);
	// A screen the server does not offer redirects to the first offered primary
	// route instead of "/" so the start redirect cannot bounce back onto it.
	const navigationHidden = !isPathnameVisible(surface, pathname, navigation);
	const redirectTo =
		accessible && navigationHidden
			? (firstVisiblePrimaryPathname(surface, navigation) ?? "/")
			: hrefWithReturnTo("/", safeReturnTo(pathname, surface, navigation));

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
				{protectedScreenNames(surface).map((name) => (
					<Stack.Protected key={name} guard={accessible && isScreenVisible(surface, name, navigation)} redirectTo={redirectTo}>
						<Stack.Screen name={name} />
					</Stack.Protected>
				))}
			</Stack>
			<UpdateRuntime />
			{extras}
		</>
	);
}
