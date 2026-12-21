import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type AuthProfile, CORE_POLICY_RULE_KEYS, type CorePolicyRuleKey } from "@reelvault/sdk/common";

import { queryKeys } from "@/common/api/queries/query-keys";
import { profileCreationBlocked, profileSwitchNeedsPin, resolveAction } from "@/common/features/viewer/viewer-logic";

const PROFILE: AuthProfile = {
	id: "profile-1",
	userId: "user-1",
	name: "Profile One",
	avatarUrl: null,
	policyId: null,
	policy: { id: null, name: null, rules: {} },
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};
describe("profile policy gates", () => {
	// Every core key the app branches on, typed against the SDK vocabulary: a
	// renamed/removed SDK key fails compilation here and in viewer-logic.
	const APP_CORE_RULE_KEYS = [
		CORE_POLICY_RULE_KEYS.blockProfileCreation,
		CORE_POLICY_RULE_KEYS.lockSwitching,
	] satisfies readonly CorePolicyRuleKey[];

	test("every core rule key the app uses exists in the SDK core list", () => {
		const sdkCoreKeys: readonly CorePolicyRuleKey[] = Object.values(CORE_POLICY_RULE_KEYS);
		for (const key of APP_CORE_RULE_KEYS) expect(sdkCoreKeys).toContain(key);
	});

	const blockedCreation: AuthProfile = {
		...PROFILE,
		policy: {
			id: "policy-kids",
			name: "Kids",
			rules: { [CORE_POLICY_RULE_KEYS.blockProfileCreation]: true },
		},
	};
	const locked: AuthProfile = {
		...PROFILE,
		policyId: "policy-kids",
		policy: {
			id: "policy-kids",
			name: "Kids",
			rules: { [CORE_POLICY_RULE_KEYS.lockSwitching]: true },
		},
	};

	test("creation is blocked only by the active profile's blockProfileCreation rule", () => {
		expect(profileCreationBlocked(blockedCreation)).toBe(true);
		expect(profileCreationBlocked(PROFILE)).toBe(false);
		expect(profileCreationBlocked(locked)).toBe(false);
		// No active profile (selection required) or an unresolved one stays unrestricted,
		// matching the server, which resolves an absent profile to no policy.
		expect(profileCreationBlocked(undefined)).toBe(false);
		expect(profileCreationBlocked(null)).toBe(false);
	});

	test("a switch-locked profile needs the target PIN only across policies", () => {
		const otherPolicy = { id: "profile-2", policyId: null };
		const samePolicy = { id: "profile-3", policyId: "policy-kids" };
		expect(profileSwitchNeedsPin(locked, otherPolicy)).toBe(true);
		expect(profileSwitchNeedsPin(locked, samePolicy)).toBe(false);
		expect(profileSwitchNeedsPin(locked, { id: locked.id, policyId: null })).toBe(false);
		expect(profileSwitchNeedsPin(PROFILE, otherPolicy)).toBe(false);
		// blockProfileCreation alone never locks switching, even across policies.
		expect(profileSwitchNeedsPin(blockedCreation, { id: "profile-2", policyId: "policy-other" })).toBe(false);
		expect(profileSwitchNeedsPin(undefined, otherPolicy)).toBe(false);
		expect(profileSwitchNeedsPin(null, otherPolicy)).toBe(false);
	});
});

describe("resolveAction", () => {
	test("an explicitly allowed decision allows", () => {
		expect(resolveAction({ play: { allowed: true } }, "play")).toEqual({ allowed: true, code: undefined });
	});

	test("a refused decision carries the server's stable code", () => {
		expect(resolveAction({ download: { allowed: false, code: "profile.downloads_blocked" } }, "download")).toEqual({
			allowed: false,
			code: "profile.downloads_blocked",
		});
	});

	test("a missing action map or a missing decision is a denial without a code", () => {
		expect(resolveAction(undefined, "play")).toEqual({ allowed: false, code: undefined });
		expect(resolveAction({}, "play")).toEqual({ allowed: false, code: undefined });
		expect(resolveAction({ download: { allowed: true } }, "play")).toEqual({ allowed: false, code: undefined });
	});
});

describe("viewer subscriptions", () => {
	test("the viewer module fetches no slice beyond navigation and the phone announcement options", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/common/features/viewer/use-viewer.ts"), "utf8");

		// The phone-only announcement hook keeps its own query options, but nothing may
		// subscribe it (or server/setup/permissions) from this module: the root shell
		// renders navigation only, and TV never renders announcements.
		expect(source).toContain("export function announcementQueryOptions()");
		expect(source).toContain("export function useMeNavigation()");
		expect(source).not.toContain("export function useViewer()");
		expect(source).not.toContain("const announcement = useQuery");
		expect(source).not.toContain("announcement: announcement.data");
		expect(source).not.toContain("reelvault.server.get()");
		expect(source).not.toContain("reelvault.setup.get()");
		expect(source).not.toContain("reelvault.me.getPermissions()");
	});
});

describe("viewer query keys", () => {
	test("slices sit under me for identity slices and stay plain", () => {
		expect(queryKeys.announcement).toEqual(["announcement"]);
		expect(queryKeys.me).toEqual(["me"]);
		expect(queryKeys.navigation).toEqual(["me", "navigation"]);
	});
});
