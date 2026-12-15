import {
	type ActionDecision,
	type AuthProfile,
	type AuthUser,
	CORE_POLICY_RULE_KEYS,
	type CorePolicyRuleKey,
	type ErrorCode,
	type MePermissions,
	type Profile,
	type ProfilePolicyRules,
	type ResourceActions,
	type ServerCapabilities,
} from "@reelvault/sdk/common";

/** The signed-in principal as the shell uses it: who, which profile and what the server allows. */
export interface ViewerSession extends MePermissions {
	user: AuthUser;
	profile: AuthProfile | null;
}

// Core rule keys come from the SDK (`CORE_POLICY_RULE_KEYS`) so a server-side
// rename fails compilation here instead of silently disabling a client gate;
// plugin-defined rule keys stay generic strings on `ProfilePolicyRules`.
function coreRuleEnabled(rules: ProfilePolicyRules, key: CorePolicyRuleKey): boolean {
	return rules[key] === true;
}

/** Whether the active profile's policy forbids creating profiles; no active profile (selection required) is unrestricted. */
export function profileCreationBlocked(profile: Pick<AuthProfile, "policy"> | null | undefined): boolean {
	return profile === null || profile === undefined
		? false
		: coreRuleEnabled(profile.policy.rules, CORE_POLICY_RULE_KEYS.blockProfileCreation);
}

/**
 * Whether leaving the active profile for `target` needs the target's PIN proof:
 * the server requires it exactly when the active policy locks switching and the
 * target runs under a different policy than the active profile.
 */
export function profileSwitchNeedsPin(
	activeProfile: Pick<AuthProfile, "id" | "policyId" | "policy"> | null | undefined,
	targetProfile: Pick<Profile, "id" | "policyId">,
): boolean {
	if (activeProfile === undefined || activeProfile === null) return false;
	if (activeProfile.id === targetProfile.id) return false;
	if (activeProfile.policyId === targetProfile.policyId) return false;
	return coreRuleEnabled(activeProfile.policy.rules, CORE_POLICY_RULE_KEYS.lockSwitching);
}

export interface ResolvedAction {
	allowed: boolean;
	/** The server's stable refusal code; present only when `allowed` is false and the server named one. */
	code: ErrorCode | undefined;
}

/**
 * Reads one server-owned decision. Only an explicit `allowed: true` allows; a missing
 * action map or a missing decision is a denial, never a client-side permission guess.
 */
export function resolveAction(actions: ResourceActions | undefined, action: keyof ResourceActions): ResolvedAction {
	const decision: ActionDecision | undefined = actions?.[action];
	if (decision?.allowed === true) return { allowed: true, code: undefined };
	return { allowed: false, code: decision?.allowed === false ? decision.code : undefined };
}

/**
 * Every server feature off. The server always sends all four flags, so this
 * only covers a missing permissions slice: nothing is offered until it resolves.
 */
export const DISABLED_CAPABILITIES: ServerCapabilities = {
	trickplay: false,
	downloads: false,
	cast: false,
	discovery: false,
};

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
		capabilities: permissions?.capabilities ?? DISABLED_CAPABILITIES,
		profileSelectionRequired: permissions?.profileSelectionRequired ?? false,
	};
}
