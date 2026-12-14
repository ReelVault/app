import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useSessionStore } from "@/common/features/session/session-store";
import { isTvBuild } from "@/common/lib/build-variant";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";

/**
 * Shared state of the unreachable-server screens: the redirect once the
 * session settles and the retry that re-validates the active server.
 */
export function useServerUnreachableScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const validateActive = useSessionStore((state) => state.validateActive);
	const [validating, setValidating] = useState(false);

	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, isTvBuild ? "tv" : "phone");

	useEffect(() => {
		if (status === "ready") router.replace(returnTo ?? "/(main)/home");
		else if (status === "profileRequired") router.replace(hrefWithReturnTo("/auth/profiles", returnTo));
		else if (status === "anonymous") router.replace(hrefWithReturnTo("/auth/login", returnTo));
		else if (status === "onboarding") router.replace(hrefWithReturnTo("/", returnTo));
	}, [status, router, returnTo]);

	const retry = async (): Promise<void> => {
		setValidating(true);
		await validateActive();
		setValidating(false);
	};

	return { router, validating, retry };
}
