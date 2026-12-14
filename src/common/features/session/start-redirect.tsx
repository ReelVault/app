import { Redirect, useLocalSearchParams } from "expo-router";
import { useSessionStore } from "@/common/features/session/session-store";
import { isTvBuild } from "@/common/lib/build-variant";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";

export default function StartRedirect() {
	const status = useSessionStore((state) => state.status);
	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, isTvBuild ? "tv" : "phone");
	if (status === "anonymous") return <Redirect href={hrefWithReturnTo("/auth/login", returnTo)} />;
	if (status === "profileRequired") return <Redirect href={hrefWithReturnTo("/auth/profiles", returnTo)} />;
	if (status === "ready") return <Redirect href={returnTo ?? "/(main)/home"} />;
	if (status === "serverUnreachable") return <Redirect href="/server-unreachable" />;
	if (status === "sessionExpired") return <Redirect href="/session-expired" />;
	return <Redirect href={hrefWithReturnTo("/connect", returnTo)} />;
}
