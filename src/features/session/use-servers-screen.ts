import { useEffect, useState } from "react";
import { createProbeClient, sessionController } from "@/client/runtime";
import type { ServerSummary } from "@/client/session-controller";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withCleanup } from "@/lib/async";
import { detach } from "@/lib/detach";

export type Reachability = "checking" | "online" | "offline";

export function hostOf(serverUrl: string): string {
	return new URL(serverUrl).host;
}

function announceSwitch(server: ServerSummary): void {
	const state = useSessionStore.getState();
	const host = hostOf(server.serverUrl);
	if (state.errorMessage !== undefined || state.status === "serverUnreachable") showToast(t().serversSwitchFail(), "error");
	else if (state.status === "ready") showToast(t().serverConnected(host), "success");
	else showToast(t().serversSwitchedLogin(host), "info");
}

/**
 * The server-list state shared by the phone and TV screens: the saved
 * servers, a reachability probe for each, and the switch guard. The screens
 * keep only their own layout and removal confirmation.
 */
export function useServersScreen() {
	const switchServer = useSessionStore((state) => state.switchServer);
	const removeServer = useSessionStore((state) => state.removeServer);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const activeServerUrl = useSessionStore((state) => state.serverUrl);
	const [servers, setServers] = useState<ServerSummary[]>(() => sessionController.listServers());
	const [reachability, setReachability] = useState<Record<string, Reachability>>({});
	const [removalTarget, setRemovalTarget] = useState<ServerSummary | undefined>();
	const [switchingId, setSwitchingId] = useState<string | undefined>();

	useEffect(() => {
		const check = async (): Promise<void> => {
			const entries = sessionController.listServers();
			setReachability((previous) => {
				const next = { ...previous };
				for (const server of entries) next[server.id] = "checking";
				return next;
			});
			await Promise.all(
				entries.map(async (server) => {
					const probe = createProbeClient(server.serverUrl);
					const reachable = await probe.health.check().then(
						() => true,
						() => false,
					);
					setReachability((previous) => ({ ...previous, [server.id]: reachable ? "online" : "offline" }));
				}),
			);
		};
		detach(check());
	}, []);

	const pick = (server: ServerSummary): void => {
		if (switchingId !== undefined) return;
		setSwitchingId(server.id);
		detach(
			withCleanup(
				async () => {
					await switchServer(server.id);
					announceSwitch(server);
				},
				() => setSwitchingId(undefined),
			),
		);
	};

	return {
		servers,
		setServers,
		reachability,
		removalTarget,
		setRemovalTarget,
		switchingId,
		errorMessage,
		activeServerUrl,
		pick,
		removeServer,
	};
}
