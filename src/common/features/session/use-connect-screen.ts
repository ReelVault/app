import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { sessionController } from "@/common/api/runtime";
import { useLanDiscovery } from "@/common/features/discovery/use-lan-discovery";
import { useSessionStore } from "@/common/features/session/session-store";
import { withBusy } from "@/common/lib/async";

/**
 * Shared state of the connect screens: the redirect once a session settles,
 * the address field, LAN discovery and the connect call. Phone and TV render
 * it differently but make the same decisions.
 */
export function useConnectScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const connect = useSessionStore((state) => state.connect);
	const [url, setUrl] = useState("");
	const [connecting, setConnecting] = useState(false);
	const discovery = useLanDiscovery();
	const hasSavedServers = sessionController.listServers().length > 0;

	useEffect(() => {
		if (status === "anonymous") router.replace("/auth/login");
		else if (status === "profileRequired") router.replace("/auth/profiles");
		else if (status === "ready") router.replace("/(main)/home");
	}, [status, router]);

	const submit = (): Promise<void> =>
		withBusy(setConnecting, async () => {
			await connect(url);
		});

	return { router, status, errorMessage, url, setUrl, connecting, discovery, hasSavedServers, submit };
}
