import {
	type ActionDecision,
	type AuthProfile,
	CORE_POLICY_RULE_KEYS,
	type CorePolicyRuleKey,
	type ErrorCode,
	type Profile,
	type ProfilePolicyRules,
	type ResourceActions,
} from "@reelvault/sdk/common";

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
