import { ReelVaultError } from "@reelvault/sdk/client";
import type { MeNavigation } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { capabilityEnabled, hasViewerPermission, viewerSessionFrom } from "./viewer-logic";

/**
 * A 401/403/404 is a settled answer, not a transient failure; one retry keeps
 * the total bounded (the SDK client already retries once underneath).
 */
function viewerRetry(failureCount: number, error: unknown): boolean {
	if (error instanceof ReelVaultError && (error.status === 401 || error.status === 403 || error.status === 404)) return false;
	return failureCount < 1;
}

const STALE_TIME = 300_000;

/** Bare `/server` core only: capabilities come from `/me/permissions`, never from here. */
function serverQueryOptions() {
	return {
		queryKey: queryKeys.server,
		queryFn: () => reelvault.server.get(),
		staleTime: STALE_TIME,
		retry: viewerRetry,
	};
}

function setupQueryOptions() {
	return {
		queryKey: queryKeys.setup,
		queryFn: () => reelvault.setup.get(),
		staleTime: STALE_TIME,
		retry: viewerRetry,
	};
}

export function announcementQueryOptions() {
	return {
		queryKey: queryKeys.announcement,
		queryFn: () => reelvault.announcement.get(),
		staleTime: STALE_TIME,
		retry: viewerRetry,
	};
}

function permissionsQueryOptions() {
	return {
		queryKey: queryKeys.permissions,
		queryFn: () => reelvault.me.getPermissions(),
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

/**
 * Viewer queries run only once a server is configured (public slices) and,
 * for the identity slices, once the session store reports a signed-in
 * identity. The `/me` slice is the session store itself: bootstrap already
 * derives identity from `/me`, so `useViewer` composes that instead of
 * fetching the same resource a second time. A failed or never-loaded slice
 * reads as absent, and consumers fall back to manifest behavior, so a cold
 * offline start is unaffected.
 */
function useViewerGates(): { publicEnabled: boolean; identityEnabled: boolean } {
	const serverId = useSessionStore((state) => state.serverId);
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	return {
		publicEnabled: serverId !== undefined,
		identityEnabled: expiry === "valid" && (identity === "ready" || identity === "profileRequired"),
	};
}

function useServerInfo() {
	const { publicEnabled } = useViewerGates();
	return useQuery({ ...serverQueryOptions(), enabled: publicEnabled });
}

function useSetupState() {
	const { publicEnabled } = useViewerGates();
	return useQuery({ ...setupQueryOptions(), enabled: publicEnabled });
}

/** Navigation slice only — shell surfaces subscribe this instead of the composite viewer. */
export function useMeNavigation(): {
	navigation: MeNavigation | null;
	isLoading: boolean;
	isError: boolean;
} {
	const { identityEnabled } = useViewerGates();
	const query = useQuery({ ...navigationQueryOptions(), enabled: identityEnabled });
	return {
		navigation: query.data ?? null,
		isLoading: query.isLoading,
		isError: query.isError,
	};
}

/**
 * The viewer as the shell needs it: public slices plus the session-store
 * identity (already derived from `/me` at bootstrap) composed with the
 * server's permissions, capabilities and navigation. Simpler than the
 * website viewer: no admin tree, so `isAdmin` only reports the permission.
 */
export function useViewer() {
	const { publicEnabled, identityEnabled } = useViewerGates();
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const server = useServerInfo();
	const setup = useSetupState();
	const announcement = useQuery({ ...announcementQueryOptions(), enabled: publicEnabled });
	const permissionsQuery = useQuery({ ...permissionsQueryOptions(), enabled: identityEnabled });
	const { navigation } = useMeNavigation();
	const session = viewerSessionFrom(user, activeProfile, permissionsQuery.data);
	const permissions = session?.permissions ?? [];

	function hasPermission(permission: Parameters<typeof hasViewerPermission>[1]): boolean {
		return hasViewerPermission(permissions, permission);
	}

	return {
		server: server.data ?? null,
		setup: setup.data ?? null,
		announcement: announcement.data ?? null,
		session,
		navigation,
		permissions,
		capabilities: session?.capabilities ?? {},
		hasPermission,
		capability: (name: string) => capabilityEnabled(session?.capabilities, name),
		isAdmin: hasPermission("admin.access"),
		isLoading: server.isLoading || setup.isLoading || permissionsQuery.isLoading,
		isError: server.isError || setup.isError || permissionsQuery.isError,
	};
}
