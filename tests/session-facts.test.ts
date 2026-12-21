import { describe, expect, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

import {
	type Availability,
	availabilityForError,
	classifyAuthError,
	deriveScreen,
	deriveStatus,
	identityFromSnapshot,
	isDegraded,
	reduceAvailability,
	type SessionFacts,
} from "@/common/features/session/session-facts";

function facts(partial: Partial<SessionFacts> = {}): SessionFacts {
	return {
		hydrated: true,
		identity: "ready",
		availability: "reachable",
		expiry: "valid",
		setupRequired: false,
		denied: false,
		...partial,
	};
}

describe("reduceAvailability", () => {
	test("netinfo link loss is offline, and link return reopens the question instead of claiming reachable", () => {
		expect(reduceAvailability("reachable", { type: "netinfo", online: false })).toBe("offline");
		expect(reduceAvailability("offline", { type: "netinfo", online: true })).toBe("unknown");
		expect(reduceAvailability("unreachable", { type: "netinfo", online: true })).toBe("unreachable");
		expect(reduceAvailability("serverError", { type: "netinfo", online: true })).toBe("serverError");
	});

	test("a probe success is reachable", () => {
		expect(reduceAvailability("offline", { type: "probe-success" })).toBe("reachable");
		expect(reduceAvailability("unknown", { type: "probe-success" })).toBe("reachable");
	});

	test("network and timeout probe failures are unreachable", () => {
		expect(reduceAvailability("unknown", { type: "probe-failure", error: new NetworkError("down", "http://x/v1/me") })).toBe("unreachable");
		expect(reduceAvailability("unknown", { type: "probe-failure", error: new TimeoutError("http://x/v1/me", 8_000) })).toBe("unreachable");
		expect(reduceAvailability("unknown", { type: "probe-failure", error: new TypeError("Network request failed") })).toBe("unreachable");
	});

	test("a 5xx probe failure is a server error", () => {
		expect(
			reduceAvailability("unknown", {
				type: "probe-failure",
				error: new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, "http://x/v1/me"),
			}),
		).toBe("serverError");
	});

	test("a 401 probe failure means the server answered, so availability is reachable", () => {
		expect(
			reduceAvailability("unknown", {
				type: "probe-failure",
				error: new ReelVaultError(401, "Unauthorized", { code: "auth.session_invalid" }, "http://x/v1/me"),
			}),
		).toBe("reachable");
	});
});

describe("availabilityForError", () => {
	test("maps each failure kind explicitly", () => {
		expect(availabilityForError(new NetworkError("down", "http://x"))).toBe("unreachable");
		expect(availabilityForError(new TimeoutError("http://x", 1_000))).toBe("unreachable");
		expect(availabilityForError(new ReelVaultError(503, "Service Unavailable", {}, "http://x"))).toBe("serverError");
		expect(availabilityForError(new ReelVaultError(404, "Not Found", {}, "http://x"))).toBe("reachable");
		expect(availabilityForError(new Error("boom"))).toBe("unreachable");
	});
});

describe("classifyAuthError", () => {
	test("maps cold and warm 401s to expired", () => {
		expect(classifyAuthError(new ReelVaultError(401, "Unauthorized", { code: "auth.session_invalid" }, "http://x/v1/me"))).toBe("expired");
		expect(classifyAuthError(new ReelVaultError(401, "Unauthorized", {}, "http://x/v1/me"))).toBe("expired");
	});

	test("a profile-required 401 is not an expiry", () => {
		expect(classifyAuthError(new ReelVaultError(401, "Unauthorized", { code: "auth.profile_required" }, "http://x/v1/me"))).toBe(
			"profile-required",
		);
	});

	test("403 and denied codes classify as denied", () => {
		expect(classifyAuthError(new ReelVaultError(403, "Forbidden", { code: "forbidden" }, "http://x"))).toBe("denied");
		expect(classifyAuthError(new ReelVaultError(403, "Forbidden", {}, "http://x"))).toBe("denied");
		expect(classifyAuthError(new ReelVaultError(400, "Bad Request", { code: "permission.denied" }, "http://x"))).toBe("denied");
	});

	test("non-401 failures are neither", () => {
		expect(classifyAuthError(new ReelVaultError(500, "Internal Server Error", {}, "http://x"))).toBe("other");
		expect(classifyAuthError(new NetworkError("down", "http://x"))).toBe("other");
		expect(classifyAuthError(undefined)).toBe("other");
	});
});

describe("identityFromSnapshot", () => {
	test("derives identity from storage alone", () => {
		expect(identityFromSnapshot({ hasServer: false, hasSessionCookie: false, profileId: undefined })).toBe("onboarding");
		expect(identityFromSnapshot({ hasServer: true, hasSessionCookie: false, profileId: undefined })).toBe("anonymous");
		expect(identityFromSnapshot({ hasServer: true, hasSessionCookie: true, profileId: undefined })).toBe("profileRequired");
		expect(identityFromSnapshot({ hasServer: true, hasSessionCookie: true, profileId: "p1" })).toBe("ready");
	});
});

describe("deriveStatus", () => {
	test("expiry wins over identity", () => {
		expect(deriveStatus(facts({ expiry: "expired" }))).toBe("sessionExpired");
		expect(deriveStatus(facts({ setupRequired: true, identity: "anonymous" }))).toBe("setupRequired");
	});

	test("a denied account has its own status, after expiry and before degraded availability", () => {
		expect(deriveStatus(facts({ denied: true }))).toBe("accessDenied");
		expect(deriveStatus(facts({ denied: true, expiry: "expired" }))).toBe("sessionExpired");
		expect(deriveStatus(facts({ denied: true, availability: "offline" }))).toBe("accessDenied");
	});

	test("a degraded ready session derives the legacy unreachable status", () => {
		expect(deriveStatus(facts({ availability: "offline" }))).toBe("serverUnreachable");
		expect(deriveStatus(facts({ availability: "unreachable" }))).toBe("serverUnreachable");
		expect(deriveStatus(facts({ availability: "serverError" }))).toBe("serverUnreachable");
		expect(deriveStatus(facts({ availability: "unknown" }))).toBe("ready");
		expect(deriveStatus(facts({ identity: "profileRequired", availability: "offline" }))).toBe("profileRequired");
	});
});

describe("deriveScreen", () => {
	test("degraded ready renders main only with a saved library, otherwise the blocking screen", () => {
		expect(deriveScreen(facts({ availability: "offline" }), true)).toBe("main");
		expect(deriveScreen(facts({ availability: "offline" }), false)).toBe("server-unreachable");
		expect(deriveScreen(facts({ availability: "serverError" }), false)).toBe("server-unreachable");
		expect(deriveScreen(facts({ availability: "unreachable" }), true)).toBe("main");
	});

	test("expiry wins over every identity", () => {
		expect(deriveScreen(facts({ expiry: "expired" }), true)).toBe("session-expired");
		expect(deriveScreen(facts({ expiry: "expired", identity: "anonymous", availability: "offline" }), false)).toBe("session-expired");
	});

	test("a denied account renders the no-access screen instead of main", () => {
		expect(deriveScreen(facts({ denied: true }), true)).toBe("access-denied");
		expect(deriveScreen(facts({ denied: true, availability: "offline" }), false)).toBe("access-denied");
		expect(deriveScreen(facts({ denied: true, expiry: "expired" }), true)).toBe("session-expired");
	});

	test("signed-out identities ignore availability", () => {
		expect(deriveScreen(facts({ identity: "onboarding" }), false)).toBe("connect");
		expect(deriveScreen(facts({ setupRequired: true, identity: "anonymous" }), false)).toBe("connect");
		expect(deriveScreen(facts({ identity: "anonymous", availability: "unreachable" }), false)).toBe("login");
		expect(deriveScreen(facts({ identity: "profileRequired", availability: "unknown" }), false)).toBe("profiles");
		expect(deriveScreen(facts({ identity: "profileRequired", availability: "offline" }), false)).toBe("server-unreachable");
		expect(deriveScreen(facts({ identity: "profileRequired", availability: "offline" }), true)).toBe("profiles");
	});

	test("boot before hydration", () => {
		expect(deriveScreen(facts({ hydrated: false }), true)).toBe("boot");
	});
});

describe("isDegraded", () => {
	test("unknown and reachable are not degraded", () => {
		const values: Availability[] = ["unknown", "reachable", "offline", "unreachable", "serverError"];
		expect(values.map(isDegraded)).toEqual([false, false, true, true, true]);
	});
});
