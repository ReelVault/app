import { Redirect, useLocalSearchParams } from "expo-router";

import { deriveScreen, type SessionScreen } from "@/common/features/session/session-facts";
import { useSessionStore } from "@/common/features/session/session-store";
import { useHasSavedLibrary } from "@/common/features/session/use-saved-library";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { isTvBuild } from "@/common/lib/build-variant";
import { firstVisiblePrimaryPathname, hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";

const SCREEN_HREFS: Record<Exclude<SessionScreen, "boot">, string> = {
	connect: "/connect",
	login: "/auth/login",
	profiles: "/auth/profiles",
	main: "/(main)/home",
	"server-unreachable": "/server-unreachable",
	"session-expired": "/session-expired",
	"access-denied": "/access-denied",
};

export default function StartRedirect() {
	const hydrated = useSessionStore((state) => state.hydrated);
	const identity = useSessionStore((state) => state.identity);
	const availability = useSessionStore((state) => state.availability);
	const expiry = useSessionStore((state) => state.expiry);
	const setupRequired = useSessionStore((state) => state.setupRequired);
	const denied = useSessionStore((state) => state.denied);
	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const surface = isTvBuild ? "tv" : "phone";
	const { navigation } = useMeNavigation();
	const returnTo = safeReturnTo(returnToParam, surface, navigation);
	const hasSavedLibrary = useHasSavedLibrary();
	const screen = deriveScreen({ hydrated, identity, availability, expiry, setupRequired, denied }, hasSavedLibrary);
	if (screen === "boot") return <Redirect href="/connect" />;
	if (screen === "main") return <Redirect href={returnTo ?? firstVisiblePrimaryPathname(surface, navigation) ?? SCREEN_HREFS.main} />;

	return <Redirect href={hrefWithReturnTo(SCREEN_HREFS[screen], returnTo)} />;
}
