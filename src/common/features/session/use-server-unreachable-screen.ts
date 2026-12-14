import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { deriveScreen } from "@/common/features/session/session-facts";
import { useSessionStore } from "@/common/features/session/session-store";
import { useHasSavedLibrary } from "@/common/features/session/use-saved-library";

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
	const validateActive = useSessionStore((state) => state.validateActive);
	const hasSavedLibrary = useHasSavedLibrary();
	const [validating, setValidating] = useState(false);
	const screen = deriveScreen({ hydrated, identity, availability, expiry, setupRequired }, hasSavedLibrary);

	useEffect(() => {
		if (screen === "main") router.replace("/(main)/home");
		else if (screen === "profiles") router.replace("/auth/profiles");
		else if (screen === "login") router.replace("/auth/login");
		else if (screen === "session-expired") router.replace("/session-expired");
		else if (screen === "connect") router.replace("/");
	}, [screen, router]);

	const retry = async (): Promise<void> => {
		setValidating(true);
		await validateActive();
		setValidating(false);
	};

	return { router, validating, retry, hasSavedLibrary };
}
