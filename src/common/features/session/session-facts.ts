import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

/** Who the stored/server session says the user is, independent of connectivity. */
export type SessionIdentity = "onboarding" | "anonymous" | "profileRequired" | "ready";

/** Whether the active server can be reached right now. */
export type Availability = "unknown" | "reachable" | "offline" | "unreachable" | "serverError";

/** Whether the server has rejected the session credential (401). */
export type SessionExpiry = "valid" | "expired";

/** Legacy single status, derived from the facts so existing consumers keep working. */
export type SessionStatus =
	| "boot"
	| "onboarding"
	| "setupRequired"
	| "anonymous"
	| "profileRequired"
	| "ready"
	| "serverUnreachable"
	| "sessionExpired";

export type SessionScreen = "boot" | "connect" | "login" | "profiles" | "main" | "server-unreachable" | "session-expired";

export interface SessionFacts {
	hydrated: boolean;
	identity: SessionIdentity;
	availability: Availability;
	expiry: SessionExpiry;
	setupRequired: boolean;
}

export function isDegraded(availability: Availability): boolean {
	return availability === "offline" || availability === "unreachable" || availability === "serverError";
}

/** A 401 means the server answered, so it is reachable; only its credential expired. */
export function availabilityForError(error: unknown): Availability {
	if (error instanceof NetworkError || error instanceof TimeoutError) return "unreachable";
	if (error instanceof ReelVaultError) return error.status >= 500 ? "serverError" : "reachable";
	return "unreachable";
}

export type AvailabilityEvent =
	| { type: "netinfo"; online: boolean }
	| { type: "probe-success" }
	| { type: "probe-failure"; error: unknown };

export function reduceAvailability(current: Availability, event: AvailabilityEvent): Availability {
	switch (event.type) {
		case "netinfo":
			// Link loss is offline; link return only re-opens the question until a probe answers.
			if (!event.online) return "offline";
			return current === "offline" ? "unknown" : current;
		case "probe-success":
			return "reachable";
		case "probe-failure":
			return availabilityForError(event.error);
		default:
			return current;
	}
}

export type AuthErrorKind = "profile-required" | "expired" | "other";

/** Cold and warm 401s classify the same: credential rejected, unless a profile choice is required. */
export function classifyAuthError(error: unknown): AuthErrorKind {
	if (error instanceof ReelVaultError && error.status === 401) {
		return error.code === "auth.profile_required" ? "profile-required" : "expired";
	}
	return "other";
}

export interface StoredSnapshot {
	hasServer: boolean;
	hasSessionCookie: boolean;
	profileId: string | undefined;
}

/** The identity storage alone can prove: a server, a session cookie and a profile cookie. */
export function identityFromSnapshot(snapshot: StoredSnapshot): SessionIdentity {
	if (!snapshot.hasServer) return "onboarding";
	if (!snapshot.hasSessionCookie) return "anonymous";
	return snapshot.profileId !== undefined ? "ready" : "profileRequired";
}

/** "boot" exists only as the store's pre-hydration initial value; every applied fact set derives past it. */
export function deriveStatus(facts: SessionFacts): SessionStatus {
	if (facts.expiry === "expired") return "sessionExpired";
	if (facts.setupRequired) return "setupRequired";
	if (facts.identity === "ready" && isDegraded(facts.availability)) return "serverUnreachable";
	return facts.identity;
}

export function deriveScreen(facts: SessionFacts, hasSavedLibrary: boolean): SessionScreen {
	if (!facts.hydrated) return "boot";
	if (facts.expiry === "expired") return "session-expired";
	if (facts.setupRequired || facts.identity === "onboarding") return "connect";
	if (facts.identity === "anonymous") return "login";
	if (isDegraded(facts.availability) && !hasSavedLibrary) return "server-unreachable";
	return facts.identity === "profileRequired" ? "profiles" : "main";
}

export function selectMutationsEnabled(facts: SessionFacts): boolean {
	return (
		facts.hydrated &&
		facts.expiry === "valid" &&
		!facts.setupRequired &&
		!isDegraded(facts.availability) &&
		(facts.identity === "ready" || facts.identity === "profileRequired")
	);
}
