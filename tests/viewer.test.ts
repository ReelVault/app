import { describe, expect, test } from "bun:test";
import type { AuthProfile, AuthUser, MePermissions } from "@reelvault/sdk/common";
import { createQueryKeys } from "@/common/api/queries/query-keys";
import { capabilityEnabled, hasViewerPermission, resolveAction, viewerSessionFrom } from "@/common/features/viewer/viewer-logic";

const USER: AuthUser = {
	id: "user-1",
	name: "User One",
	email: "user@example.com",
	emailVerified: true,
	image: null,
	role: "user",
	twoFactorEnabled: false,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};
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
const PERMISSIONS: MePermissions = {
	permissions: ["playback.play", "playlists.manage.own"],
	capabilities: { downloads: true, cast: false },
	profileSelectionRequired: false,
};

describe("viewer slice mapping", () => {
	test("session composes the bootstrap identity with the permissions slice", () => {
		expect(viewerSessionFrom(USER, PROFILE, PERMISSIONS)).toEqual({
			user: USER,
			profile: PROFILE,
			permissions: ["playback.play", "playlists.manage.own"],
			capabilities: { downloads: true, cast: false },
			profileSelectionRequired: false,
		});
	});

	test("no user means no session, even when permissions resolved", () => {
		expect(viewerSessionFrom(undefined, PROFILE, PERMISSIONS)).toBeNull();
		expect(viewerSessionFrom(undefined, undefined, undefined)).toBeNull();
	});

	test("an unresolved permissions slice keeps the identity with empty decisions", () => {
		expect(viewerSessionFrom(USER, undefined, undefined)).toEqual({
			user: USER,
			profile: null,
			permissions: [],
			capabilities: {},
			profileSelectionRequired: false,
		});
	});

	test("permissions are read from the server list, never guessed", () => {
		expect(hasViewerPermission(PERMISSIONS.permissions, "playback.play")).toBe(true);
		expect(hasViewerPermission(PERMISSIONS.permissions, "admin.access")).toBe(false);
		expect(hasViewerPermission([], "playback.play")).toBe(false);
	});

	test("a capability is enabled only when the server turns it on", () => {
		expect(capabilityEnabled(PERMISSIONS.capabilities, "downloads")).toBe(true);
		expect(capabilityEnabled(PERMISSIONS.capabilities, "cast")).toBe(false);
		expect(capabilityEnabled(PERMISSIONS.capabilities, "trickplay")).toBe(false);
		expect(capabilityEnabled(undefined, "downloads")).toBe(false);
		expect(capabilityEnabled({}, "downloads")).toBe(false);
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

describe("viewer query keys", () => {
	test("slices sit under me for identity slices and stay identity-scoped", () => {
		const a = createQueryKeys({ serverId: "server-a", profileId: "profile-a" });
		const b = createQueryKeys({ serverId: "server-b", profileId: "profile-b" });
		const a2 = createQueryKeys({ serverId: "server-a", profileId: "profile-a2" });

		expect(a.server).toEqual(["identity", "server-a", "profile-a", "server"]);
		expect(a.setup).toEqual(["identity", "server-a", "profile-a", "setup"]);
		expect(a.announcement).toEqual(["identity", "server-a", "profile-a", "announcement"]);
		expect(a.me).toEqual(["identity", "server-a", "profile-a", "me"]);
		expect(a.permissions).toEqual(["identity", "server-a", "profile-a", "me", "permissions"]);
		expect(a.navigation).toEqual(["identity", "server-a", "profile-a", "me", "navigation"]);
		expect(a.navigation).not.toEqual(b.navigation);
		expect(a.navigation).not.toEqual(a2.navigation);
		expect(a.permissions).not.toEqual(b.permissions);
		expect(a.server).not.toEqual(b.server);
	});
});
