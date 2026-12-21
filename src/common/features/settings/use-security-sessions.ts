import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";

import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { useAuthSessions, useRevokeSession } from "@/common/features/settings/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { formatShortDate } from "@/common/lib/format";
import { showToast } from "@/common/lib/toast-store";

/**
 * The signed-in device list and its actions, shared by the phone and TV
 * security screens.
 */
export function useSecuritySessions() {
	const router = useRouter();
	const user = useSessionStore((state) => state.user);
	const refresh = useSessionStore((state) => state.refresh);
	const sessionsQuery = useAuthSessions();
	const revoke = useRevokeSession();
	const revokeOthers = useMutation({
		mutationFn: () => reelvault.me.revokeOtherSessions(),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.me, "sessions"] }));
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});

	return {
		router,
		user,
		refresh,
		sessions: sessionsQuery.data,
		hasOtherSessions: sessionsQuery.data?.data.some((session) => !session.isCurrent) ?? false,
		sessionsIsPending: sessionsQuery.isPending,
		sessionsIsError: sessionsQuery.isError,
		refetchSessions: sessionsQuery.refetch,
		revoke,
		revokeOthers,
	};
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
	return `${ipLabel(session.ipAddress)} • ${formatShortDate(session.createdAt)}${session.isCurrent ? ` • ${t().securityCurrentSession()}` : ""}`;
}
