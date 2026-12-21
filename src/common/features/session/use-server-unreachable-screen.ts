import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { deriveScreen } from "@/common/features/session/session-facts";
import { useSessionStore } from "@/common/features/session/session-store";
import { useHasSavedLibrary } from "@/common/features/session/use-saved-library";
import { isTvBuild } from "@/common/lib/build-variant";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";
import { isInsecureHttpUrl } from "@/common/lib/server-url";

/**
 * Shared state of the unreachable-server screens: the redirect once the
 * session settles, whether a saved library can be browsed instead, and the
 * retry that re-validates the active server.
 */
export function useServerUnreachableScreen() {
	const router = useRouter();
	const hydrated = useSessionStore((state) => state.hydrated);
	const identity = useSessionStore((state) => state.identity);
	const availability = useSessionStore((state) => state.availability);
	const expiry = useSessionStore((state) => state.expiry);
	const setupRequired = useSessionStore((state) => state.setupRequired);
	const denied = useSessionStore((state) => state.denied);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const insecureServer = serverUrl !== undefined && isInsecureHttpUrl(serverUrl);
	const validateActive = useSessionStore((state) => state.validateActive);
	const hasSavedLibrary = useHasSavedLibrary();
	const [validating, setValidating] = useState(false);
	const screen = deriveScreen({ hydrated, identity, availability, expiry, setupRequired, denied }, hasSavedLibrary);

	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, isTvBuild ? "tv" : "phone");

	useEffect(() => {
		if (screen === "main") router.replace(returnTo ?? "/(main)/home");
		else if (screen === "profiles") router.replace(hrefWithReturnTo("/auth/profiles", returnTo));
		else if (screen === "login") router.replace(hrefWithReturnTo("/auth/login", returnTo));
		else if (screen === "session-expired") router.replace("/session-expired");
		else if (screen === "access-denied") router.replace("/access-denied");
		else if (screen === "connect") router.replace(hrefWithReturnTo("/", returnTo));
	}, [screen, router, returnTo]);

	const retry = async (): Promise<void> => {
		setValidating(true);
		await validateActive();
		setValidating(false);
	};

	return { router, validating, retry, hasSavedLibrary, insecureServer, errorMessage };
}
