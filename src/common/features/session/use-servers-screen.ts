import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { BackHandler } from "react-native";

import { createProbeClient, sessionController } from "@/common/api/runtime";
import type { ServerSummary } from "@/common/api/session-controller";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { runWithFailureReport, withCleanup } from "@/common/lib/async";
import { backOr } from "@/common/lib/back-or";
import { detach } from "@/common/lib/detach";
import { isInsecureHttpUrl, serverHost, serverWasRemoved } from "@/common/lib/server-url";
import { showToast } from "@/common/lib/toast-store";

export type Reachability = "checking" | "online" | "offline" | "blocked";

function isBlockedServer(server: ServerSummary): boolean {
	return isInsecureHttpUrl(server.serverUrl);
}

export function reachabilityLabel(state: Reachability): string {
	if (state === "online") return t().serversOnline();
	if (state === "offline") return t().serversOffline();
	if (state === "blocked") return t().serversInsecureLabel();
	return t().serversChecking();
}

function announceSwitch(server: ServerSummary): void {
	const state = useSessionStore.getState();
	const host = serverHost(server.serverUrl);
	if (state.errorMessage !== undefined || state.status === "serverUnreachable") showToast(t().serversSwitchFail(), "error");
	else if (state.status === "ready") showToast(t().serverConnected(host), "success");
	else showToast(t().serversSwitchedLogin(host), "info");
}

interface ServersScreenOptions {
	onAfterRemoval?: () => void;
}

/**
 * The server-list state shared by the phone and TV screens: the saved
 * servers, a reachability probe for each, the switch guard, and the
 * removal-confirmation flow. The screens keep only their own layout,
 * dialog presentation, and copy; the phone screen passes `onAfterRemoval`
 * for its onboarding redirect, which TV does not perform.
 */
export function useServersScreen(options: ServersScreenOptions = {}) {
	const switchServer = useSessionStore((state) => state.switchServer);
	const removeServer = useSessionStore((state) => state.removeServer);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const activeServerUrl = useSessionStore((state) => state.serverUrl);
	const [servers, setServers] = useState<ServerSummary[]>(() => sessionController.listServers());
	const [reachability, setReachability] = useState<Record<string, Reachability>>({});
	const [removalTarget, setRemovalTarget] = useState<ServerSummary | undefined>();
	const [switchingId, setSwitchingId] = useState<string | undefined>();
	const [removingId, setRemovingId] = useState<string | undefined>();
	const router = useRouter();

	// The unreachable and expired-session screens replace themselves with this one, leaving nothing to go back to.
	useEffect(() => {
		const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
			if (router.canGoBack()) return false;
			router.replace("/");
			return true;
		});
		return () => subscription.remove();
	}, [router]);

	const goBack = (): void => {
		backOr(router, "/");
	};

	useFocusEffect(
		useCallback(() => {
			let cancelled = false;
			const entries = sessionController.listServers();
			setServers(entries);
			const check = async (): Promise<void> => {
				setReachability((previous) => {
					const next = { ...previous };
					for (const server of entries) next[server.id] = isBlockedServer(server) ? "blocked" : "checking";
					return next;
				});
				await Promise.all(
					entries
						.filter((server) => !isBlockedServer(server))
						.map(async (server) => {
							const probe = createProbeClient(server.serverUrl);
							const reachable = await probe.health.check().then(
								() => true,
								() => false,
							);
							if (!cancelled) setReachability((previous) => ({ ...previous, [server.id]: reachable ? "online" : "offline" }));
						}),
				);
			};
			detach(check());
			return () => {
				cancelled = true;
			};
		}, []),
	);

	const pick = (server: ServerSummary): void => {
		if (switchingId !== undefined || removingId !== undefined) return;
		if (isBlockedServer(server)) {
			showToast(t().serversInsecureWarning(), "error");
			return;
		}
		if (server.id === sessionController.activeServer()?.id) return;
		setSwitchingId(server.id);
		detach(
			withCleanup(
				() =>
					runWithFailureReport(
						async () => {
							await switchServer(server.id);
							setServers(sessionController.listServers());
							announceSwitch(server);
						},
						() => {
							setServers(sessionController.listServers());
							showToast(t().errorGeneric(), "error");
						},
					),
				() => setSwitchingId(undefined),
			),
		);
	};

	const requestRemoval = (server: ServerSummary): void => {
		if (switchingId !== undefined || removingId !== undefined) return;
		setRemovalTarget(server);
	};

	const cancelRemoval = (): void => {
		setRemovalTarget(undefined);
	};

	const confirmRemoval = (): void => {
		if (removalTarget === undefined || removingId !== undefined) return;
		const target = removalTarget;
		setRemovalTarget(undefined);
		setRemovingId(target.id);
		detach(
			withCleanup(
				() =>
					runWithFailureReport(
						async () => {
							await removeServer(target.id);
							setServers(sessionController.listServers());
							// A server switch during the removal aborts it in the store (epoch changed), so the
							// server can still be on the list: only claim success when it is actually gone.
							if (serverWasRemoved(sessionController.listServers(), target.id)) {
								showToast(t().serversRemoved(), "info");
								options.onAfterRemoval?.();
							}
						},
						() => {
							setServers(sessionController.listServers());
							showToast(t().errorGeneric(), "error");
						},
					),
				() => setRemovingId(undefined),
			),
		);
	};

	return {
		servers,
		reachability,
		removalTarget,
		switchingId,
		removingId,
		errorMessage,
		activeServerUrl,
		goBack,
		pick,
		requestRemoval,
		confirmRemoval,
		cancelRemoval,
	};
}
