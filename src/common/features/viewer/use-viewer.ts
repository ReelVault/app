import { ReelVaultError } from "@reelvault/sdk/client";
import type { MeNavigation } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { retryQueryWhileOnline } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";

/**
 * A 401/403/404 is a settled answer, not a transient failure; one retry keeps
 * the total bounded (the SDK client already retries once underneath), and
 * retries wait for connectivity like the offline-first query policy.
 */
function viewerRetry(failureCount: number, error: unknown): boolean {
	if (error instanceof ReelVaultError && (error.status === 401 || error.status === 403 || error.status === 404)) return false;
	return retryQueryWhileOnline(failureCount);
}

const STALE_TIME = 300_000;

export function announcementQueryOptions() {
	return {
		queryKey: queryKeys.announcement,
		queryFn: () => reelvault.announcement.get(),
		staleTime: STALE_TIME,
		retry: viewerRetry,
	};
}

function navigationQueryOptions() {
	return {
		queryKey: queryKeys.navigation,
		queryFn: () => reelvault.me.getNavigation(),
		staleTime: STALE_TIME,
		retry: viewerRetry,
	};
}

/** The navigation slice is identity data: it runs only once the session store reports a signed-in identity. */
function useIdentityEnabled(): boolean {
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	return expiry === "valid" && (identity === "ready" || identity === "profileRequired");
}

/** Navigation slice only — shell surfaces subscribe this instead of a composite viewer. */
export function useMeNavigation(): {
	navigation: MeNavigation | null;
	isLoading: boolean;
	isError: boolean;
} {
	const identityEnabled = useIdentityEnabled();
	const query = useQuery({ ...navigationQueryOptions(), enabled: identityEnabled });
	return {
		navigation: query.data ?? null,
		isLoading: query.isLoading,
		isError: query.isError,
	};
}
