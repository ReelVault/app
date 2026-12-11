import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useSessionStore } from "@/common/features/session/session-store";

/**
 * Shared state of the unreachable-server screens: the redirect once the
 * session settles and the retry that re-validates the active server.
 */
export function useServerUnreachableScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const validateActive = useSessionStore((state) => state.validateActive);
	const [validating, setValidating] = useState(false);

	useEffect(() => {
		if (status === "ready") router.replace("/(main)/home");
		else if (status === "profileRequired") router.replace("/auth/profiles");
		else if (status === "anonymous") router.replace("/auth/login");
		else if (status === "onboarding") router.replace("/");
	}, [status, router]);

	const retry = async (): Promise<void> => {
		setValidating(true);
		await validateActive();
		setValidating(false);
	};

	return { router, validating, retry };
}
