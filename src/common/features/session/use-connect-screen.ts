import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { sessionController } from "@/common/api/runtime";
import { useLanDiscovery } from "@/common/features/discovery/use-lan-discovery";
import { useSessionStore } from "@/common/features/session/session-store";
import { withBusy } from "@/common/lib/async";
import { isTvBuild } from "@/common/lib/build-variant";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";
import { serverAddressUsesCleartext } from "@/common/lib/server-url";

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

	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, isTvBuild ? "tv" : "phone");

	useEffect(() => {
		if (status === "anonymous") router.replace(hrefWithReturnTo("/auth/login", returnTo));
		else if (status === "profileRequired") router.replace(hrefWithReturnTo("/auth/profiles", returnTo));
		else if (status === "ready") router.replace(returnTo ?? "/(main)/home");
	}, [status, router, returnTo]);

	const canSubmit = url.trim().length > 0;
	const submit = (): Promise<void> => {
		if (!canSubmit) return Promise.resolve();
		return withBusy(setConnecting, async () => {
			await connect(url);
		});
	};

	return {
		router,
		status,
		errorMessage,
		url,
		setUrl,
		insecureHttp: serverAddressUsesCleartext(url),
		connecting,
		canSubmit,
		discovery,
		hasSavedServers,
		submit,
	};
}
