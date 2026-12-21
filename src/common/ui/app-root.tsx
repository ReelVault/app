import { QueryClientProvider } from "@tanstack/react-query";
import { getRandomValues, randomUUID } from "expo-crypto";
import { Stack, usePathname } from "expo-router";
import { preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useState } from "react";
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
import { HYDRATION_TIMEOUT_MS, hydrationFallbackVisible, splashReady } from "@/common/features/splash/splash-timeout";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { t } from "@/common/i18n/messages";
import { installArrayPolyfills } from "@/common/lib/array-polyfills";
import { isTvBuild } from "@/common/lib/build-variant";
import { installCryptoPolyfill } from "@/common/lib/crypto-polyfill";
import { detach } from "@/common/lib/detach";
import { installGlobalErrorHandler } from "@/common/lib/global-error-handler";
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
import { useThemePreference } from "@/common/lib/use-theme-preference";
import { AppErrorBoundary } from "@/common/ui/app-error-boundary";
import { RootErrorFallback } from "@/common/ui/root-error-fallback";

const styles = StyleSheet.create({
	flex: {
		flex: 1,
		backgroundColor: "#0A0A0A",
	},
});

installArrayPolyfills();
// Before session hydration or any safeUuid consumer runs: Hermes/RN provide no globalThis.crypto.
installCryptoPolyfill({ getRandomValues, randomUUID });
installGlobalErrorHandler();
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
 * Feeds the session facts and the server theme preference into the theme lifecycle hook,
 * which owns the boot mirror sync (reset on identity change, cleared without a ready
 * session) so a previous profile's theme can never leak across profiles.
 */
function ThemePreferenceSync(): null {
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const { data: preferences } = useProfilePreferences();
	useThemePreference(activeProfileId, {
		sessionActive: identity === "ready" && expiry === "valid",
		activeProfileId,
		cookieProfileId: sessionController.currentProfileId,
		serverPreference: preferences?.theme,
	});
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
	const [hydrationTimedOut, setHydrationTimedOut] = useState(false);
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		if (!(hydrated || hydrationTimedOut)) timer = setTimeout(() => setHydrationTimedOut(true), HYDRATION_TIMEOUT_MS);
		return () => {
			if (timer !== undefined) clearTimeout(timer);
		};
	}, [hydrated, hydrationTimedOut]);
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
		const themed = isTvBuild ? shell : <ThemeProvider profileId={bootProfileId}>{shell}</ThemeProvider>;
		content = <AppErrorBoundary>{themed}</AppErrorBoundary>;
	} else if (hydrationFallbackVisible(hydrated, hydrationTimedOut)) {
		content = (
			<RootErrorFallback
				title={t().errorGeneric()}
				message={t().startupTimeoutMessage()}
				retryLabel={t().retryButton()}
				onRetry={() => detach(useSessionStore.getState().retryHydration())}
			/>
		);
	}

	return (
		<View style={styles.flex}>
			{content}
			<SplashHost ready={splashReady(hydrated, hydrationTimedOut)} />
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
	// The stack guards read only the server's navigation slice.
	const { navigation } = useMeNavigation();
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
