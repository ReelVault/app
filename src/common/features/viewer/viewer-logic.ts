import type { AuthProfile, AuthUser, MePermissions, Permission } from "@reelvault/sdk/common";

/** The signed-in principal as the shell uses it: who, which profile and what the server allows. */
export interface ViewerSession extends MePermissions {
	user: AuthUser;
	profile: AuthProfile | null;
}

export function hasViewerPermission(permissions: readonly Permission[], permission: Permission): boolean {
	return permissions.includes(permission);
}

/** A capability is on only when the server says so; missing or false stays off. */
export function capabilityEnabled(capabilities: Readonly<Record<string, boolean>> | undefined, name: string): boolean {
	return capabilities?.[name] === true;
}

/**
 * Composes the viewer session from the identity the session bootstrap already
 * derived from `/me` and the `/me/permissions` slice, so the shell never
 * fetches `/me` twice. No user means no session, whatever permissions say.
 */
export function viewerSessionFrom(
	user: AuthUser | undefined,
	profile: AuthProfile | null | undefined,
	permissions: MePermissions | undefined,
): ViewerSession | null {
	if (user === undefined) return null;
	return {
		user,
		profile: profile ?? null,
		permissions: permissions?.permissions ?? [],
		capabilities: permissions?.capabilities ?? {},
		profileSelectionRequired: permissions?.profileSelectionRequired ?? false,
	};
}
