import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { useSessionStore } from "@/features/session/session-store";
import { useAuthSessions, useRevokeSession } from "@/features/settings/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";

/**
 * The signed-in device list and its actions, shared by the phone and TV
 * security screens.
 */
export function useSecuritySessions() {
	const router = useRouter();
	const user = useSessionStore((state) => state.user);
	const refresh = useSessionStore((state) => state.refresh);
	const { data: sessions } = useAuthSessions();
	const revoke = useRevokeSession();
	const revokeOthers = useMutation({
		mutationFn: () => reelvault.auth.revokeOtherSessions(),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.me, "sessions"] }));
		},
	});

	return { router, user, refresh, sessions, revoke, revokeOthers };
}

export function deviceLabel(userAgent: string | null): string {
	if (userAgent === null || userAgent.length === 0) return t().securityUnknownDevice();
	return userAgent;
}

function ipLabel(ipAddress: string | null): string {
	if (ipAddress === null || ipAddress.length === 0) return "—";
	return ipAddress;
}

export function sessionMeta(session: { ipAddress: string | null; createdAt: string; isCurrent: boolean }): string {
	return `${ipLabel(session.ipAddress)} • ${new Date(session.createdAt).toLocaleDateString()}${session.isCurrent ? ` • ${t().securityCurrentSession()}` : ""}`;
}
