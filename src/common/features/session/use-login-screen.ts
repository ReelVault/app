import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { sessionController } from "@/common/api/runtime";
import { canSubmitLogin } from "@/common/features/session/auth-validation";
import { useSessionStore } from "@/common/features/session/session-store";
import { withBusy } from "@/common/lib/async";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";
import { isInsecureHttpUrl, serverAddressUsesCleartext, serverHost } from "@/common/lib/server-url";

interface LoginScreenOptions {
	onServerConnected?: (host: string) => void;
}

/**
 * Shared state of the login screens: the post-login redirect, the credential
 * and TOTP fields, the server switcher and the submit guard. Each platform
 * renders it with its own controls.
 */
export function useLoginScreen(options: LoginScreenOptions = {}) {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const totpRequired = useSessionStore((state) => state.totpRequired);
	const login = useSessionStore((state) => state.login);
	const verifyTotp = useSessionStore((state) => state.verifyTotp);
	const clearError = useSessionStore((state) => state.clearError);
	const connect = useSessionStore((state) => state.connect);
	const activeServerUrl = useSessionStore((state) => state.serverUrl);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [totp, setTotp] = useState("");
	const [loading, setLoading] = useState(false);
	const [serverUrl, setServerUrl] = useState(() => activeServerUrl ?? sessionController.serverUrl ?? "");
	const [serverVisible, setServerVisible] = useState(false);
	const [serverConnecting, setServerConnecting] = useState(false);

	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, isTvBuild ? "tv" : "phone");

	useEffect(() => {
		if (status === "ready") router.replace(returnTo ?? "/(main)/home");
		else if (status === "profileRequired") router.replace(hrefWithReturnTo("/auth/profiles", returnTo));
	}, [status, router, returnTo]);

	useEffect(() => {
		return () => clearError();
	}, [clearError]);

	const canSubmit = canSubmitLogin({ totpRequired, totp, email, password });
	const submit = (): Promise<void> =>
		withBusy(setLoading, async () => {
			if (totpRequired) await verifyTotp(totp);
			else await login(email.trim(), password);
		});
	const submitIfReady = (): void => {
		if (canSubmit && !loading) detach(submit());
	};
	const connectServer = (): Promise<void> =>
		withBusy(setServerConnecting, async () => {
			const connected = await connect(serverUrl);
			if (!connected) return;
			setServerVisible(false);
			if (options.onServerConnected) options.onServerConnected(serverHost(useSessionStore.getState().serverUrl ?? serverUrl));
		});

	return {
		router,
		errorMessage,
		totpRequired,
		email,
		setEmail,
		password,
		setPassword,
		totp,
		setTotp,
		loading,
		serverUrl,
		setServerUrl,
		insecureHttp: serverAddressUsesCleartext(serverUrl),
		activeServerInsecure: activeServerUrl !== undefined && isInsecureHttpUrl(activeServerUrl),
		activeServerCleartext: activeServerUrl !== undefined && serverAddressUsesCleartext(activeServerUrl),
		serverVisible,
		setServerVisible,
		serverConnecting,
		activeServerUrl,
		canSubmit,
		submit,
		submitIfReady,
		connectServer,
	};
}
