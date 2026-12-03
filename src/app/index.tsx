import { Redirect } from "expo-router";
import { useSessionStore } from "@/features/session/session-store";

export default function Index() {
	const status = useSessionStore((state) => state.status);
	if (status === "anonymous") return <Redirect href="/auth/login" />;
	if (status === "profileRequired") return <Redirect href="/auth/profiles" />;
	if (status === "ready") return <Redirect href="/(main)/home" />;
	if (status === "serverUnreachable") return <Redirect href="/server-unreachable" />;
	if (status === "sessionExpired") return <Redirect href="/session-expired" />;
	return <Redirect href="/connect" />;
}
