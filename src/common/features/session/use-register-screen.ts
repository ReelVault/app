import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { canSubmitRegister } from "@/common/features/session/auth-validation";
import { useSessionStore } from "@/common/features/session/session-store";
import { withBusy } from "@/common/lib/async";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";

/**
 * Shared state of the registration screens: the post-register redirect, the
 * credential fields and the submit guard. Phone and TV render it differently.
 */
export function useRegisterScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const register = useSessionStore((state) => state.register);
	const [username, setUsername] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [loading, setLoading] = useState(false);

	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, isTvBuild ? "tv" : "phone");

	useEffect(() => {
		if (status === "ready") router.replace(returnTo ?? "/(main)/home");
		else if (status === "profileRequired") router.replace(hrefWithReturnTo("/auth/profiles", returnTo));
	}, [status, router, returnTo]);

	const canSubmit = canSubmitRegister({ username, email, password });
	const submit = (): Promise<void> =>
		withBusy(setLoading, async () => {
			await register(username.trim(), email.trim(), password);
		});
	const submitIfReady = (): void => {
		if (canSubmit && !loading) detach(submit());
	};

	return { router, errorMessage, username, setUsername, email, setEmail, password, setPassword, loading, canSubmit, submit, submitIfReady };
}
