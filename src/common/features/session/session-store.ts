import { NetworkError, type ReelVaultClient, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { type AuthProfile, type AuthUser, ERROR_CODES, type Profile } from "@reelvault/sdk/common";
import { create } from "zustand";

import { normalizeIdentity, type QueryIdentity } from "@/common/api/identity";
import { activateQueryIdentity, dropQueryIdentity, dropQueryServer } from "@/common/api/queries/query-client";
import {
	bootClient,
	createProbeClient,
	dropServerClient,
	reelvault,
	sessionController,
	setUnauthorizedHandler,
} from "@/common/api/runtime";
import { deviceNotificationBridge } from "@/common/features/notifications/device-bridge";
import {
	decideQuickConnectScan,
	kindRequiredByServerCode,
	type QuickConnectScanDecision,
} from "@/common/features/session/quick-connect-payload";
import {
	type Availability,
	availabilityForError,
	classifyAuthError,
	deriveStatus,
	identityFromSnapshot,
	isDegraded,
	reduceAvailability,
	type SessionExpiry,
	type SessionIdentity,
	type SessionStatus,
} from "@/common/features/session/session-facts";
import { translateError, translateKnownServerError } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { isTlsCertificateError } from "@/common/lib/network-errors";
import { noop } from "@/common/lib/noop";
import { type ServerContractVerdict, serverContractVerdict } from "@/common/lib/server-contract";
import { inspectServerUrl, isInsecureHttpUrl } from "@/common/lib/server-url";

type QuickConnectApproval = { status: "approved" } | { status: "signed-in" } | { status: "failed" } | { status: "notice"; text: string };

interface SessionOutcome {
	user: AuthUser | undefined;
	activeProfile: AuthProfile | undefined;
	identity: "ready" | "profileRequired";
}

export interface SessionState {
	/** Derived from the facts below; kept for the many consumers that gate on one value. */
	status: SessionStatus;
	hydrated: boolean;
	identity: SessionIdentity;
	availability: Availability;
	expiry: SessionExpiry;
	setupRequired: boolean;
	denied: boolean;
	serverId: string | undefined;
	serverUrl: string | undefined;
	user: AuthUser | undefined;
	profiles: Profile[];
	activeProfile: AuthProfile | undefined;
	totpRequired: boolean;
	errorMessage: string | undefined;

	hydrate: () => Promise<void>;
	retryHydration: () => Promise<void>;
	validateActive: () => Promise<void>;
	setNetInfoOnline: (online: boolean) => void;
	connect: (rawUrl: string) => Promise<boolean>;
	login: (email: string, password: string) => Promise<void>;
	register: (username: string, email: string, password: string) => Promise<void>;
	verifyTotp: (code: string) => Promise<void>;
	adoptToken: (token: string) => Promise<boolean>;
	redeemQuickConnect: (code: string) => Promise<boolean>;
	approveQuickConnect: (code: string) => Promise<QuickConnectApproval>;
	selectProfile: (profileId: string, pin?: string) => Promise<boolean>;
	switchServer: (serverId: string) => Promise<void>;
	removeServer: (serverId: string) => Promise<void>;
	logout: () => Promise<void>;
	revokeSession: (status: "anonymous" | "sessionExpired") => void;
	refresh: () => Promise<void>;
	clearError: () => void;
}

function serverCodeOf(error: unknown): string | undefined {
	return error instanceof ReelVaultError ? error.code : undefined;
}

function describeError(error: unknown): string {
	return translateError(error);
}

function connectErrorMessage(error: unknown, serverAnswered: boolean): string {
	if (serverAnswered) return t().errorGeneric();
	return isTlsCertificateError(error) ? t().errorCertificate() : t().connectUnreachable();
}

function approvalFailure(error: unknown): QuickConnectApproval {
	if (error instanceof NetworkError || error instanceof TimeoutError) return { status: "notice", text: t().errorNetwork() };
	const text = translateKnownServerError(error);
	return text === undefined ? { status: "failed" } : { status: "notice", text };
}

async function deriveSessionState(signal?: AbortSignal): Promise<SessionOutcome> {
	const session = await bootClient.me.get(signal === undefined ? undefined : { signal });
	const activeProfile = session.profile ?? undefined;
	return {
		user: session.user ?? undefined,
		activeProfile,
		identity: activeProfile ? "ready" : "profileRequired",
	};
}

const PROFILE_REQUIRED: SessionOutcome = {
	user: undefined,
	activeProfile: undefined,
	identity: "profileRequired",
};

function deriveOutcomeOrProfileRequired(): Promise<SessionOutcome | null> {
	return deriveSessionState().catch((error: unknown) => (classifyAuthError(error) === "profile-required" ? PROFILE_REQUIRED : null));
}

function storedIdentity(): SessionIdentity {
	return identityFromSnapshot({
		hasServer: sessionController.activeServer() !== undefined,
		hasSessionCookie: sessionController.getCookieHeader() !== undefined,
		profileId: sessionController.currentProfileId,
	});
}

/**
 * Identity epoch: bumped whenever the active server, account or profile may have changed.
 * An async ending captured the epoch before its await and applies its result only while the
 * epoch is unchanged, so a slow derive from the previous server or profile cannot overwrite
 * the identity that replaced it (the store set, not the request, is what races).
 */
let identityEpoch = 0;

let validationController: AbortController | undefined;

function abortValidation(): void {
	validationController?.abort();
	validationController = undefined;
}

function bumpIdentityEpoch() {
	abortValidation();
	identityEpoch += 1;
	return identityEpoch;
}

function isCurrentIdentity(epoch: number): boolean {
	return epoch === identityEpoch;
}

/**
 * A failed identity save rolls the controller back, but the push release that ran before the save
 * already unregistered this device. Restoring re-syncs the released target; it is a no-op when
 * nothing was released or a newer identity already superseded the release.
 */
async function restorePushAfterFailedSave(epoch: number): Promise<void> {
	if (!isCurrentIdentity(epoch)) return;
	await deviceNotificationBridge().restorePushRegistration();
}

let hydrateInFlight: Promise<void> | undefined;
let hydrateGeneration = 0;

function identityOfState(state: Pick<SessionState, "serverId" | "activeProfile">): QueryIdentity {
	return normalizeIdentity({ serverId: state.serverId, profileId: state.activeProfile?.id });
}

/**
 * Best-effort contract verdict of a server. A failed probe is `unknown`, never a refusal:
 * an old server without the contract fields must keep working exactly as before.
 */
async function contractVerdictOf(probe: ReelVaultClient, signal?: AbortSignal): Promise<ServerContractVerdict> {
	try {
		return serverContractVerdict(await probe.server.get({}, signal === undefined ? undefined : { signal }));
	} catch {
		return "unknown";
	}
}

/** The refusal text for a server this build cannot talk to, or undefined when it can. */
function contractErrorMessage(verdict: ServerContractVerdict): string | undefined {
	if (verdict === "server_older") return t().connectServerTooOld();
	if (verdict === "app_older") return t().connectAppTooOld();
	return undefined;
}

export const useSessionStore = create<SessionState>()((set, get) => {
	const apply = (partial: Partial<SessionState>): void => {
		const serverId = sessionController.activeServer()?.id;
		const next = { ...get(), ...partial, serverId };
		set({ ...partial, serverId, status: deriveStatus(next) });
		// The cache follows the store's identity in the same set: the provider
		// client and imperative calls all move to the new identity together,
		// with the previous identity's client kept for a switch back.
		activateQueryIdentity(identityOfState(next));
	};

	return {
		status: "boot",
		hydrated: false,
		identity: "onboarding",
		availability: "unknown",
		expiry: "valid",
		setupRequired: false,
		denied: false,
		serverId: undefined,
		serverUrl: undefined,
		user: undefined,
		profiles: [],
		activeProfile: undefined,
		totpRequired: false,
		errorMessage: undefined,

		hydrate: () => {
			if (get().hydrated) return Promise.resolve();
			if (hydrateInFlight !== undefined) return hydrateInFlight;
			const generation = ++hydrateGeneration;
			hydrateInFlight = (async () => {
				const epoch = bumpIdentityEpoch();
				setUnauthorizedHandler((requestUrl) => {
					// A 401 still in flight from a server we already switched away from must not end the new session.
					if (requestUrl.startsWith("http") && !sessionController.isSameOrigin(requestUrl)) return;
					const state = useSessionStore.getState();
					if (state.expiry !== "valid") return;
					if (state.identity !== "ready" && state.identity !== "profileRequired") return;
					const serverId = sessionController.activeServer()?.id;
					if (serverId === undefined || sessionController.getCookieHeader() === undefined) return;
					useSessionStore.getState().revokeSession("sessionExpired");
				});
				try {
					// Storage only: the router mounts on this, the network probe runs behind it.
					await sessionController.hydrate();
					if (!isCurrentIdentity(epoch)) return;
					const identity = storedIdentity();
					const serverUrl = sessionController.serverUrl;
					const insecureServer = serverUrl !== undefined && isInsecureHttpUrl(serverUrl);
					apply({
						serverUrl,
						identity,
						expiry: "valid",
						setupRequired: false,
						denied: false,
						availability: insecureServer ? "unreachable" : "unknown",
					});
					if (identity === "onboarding" || insecureServer) return;
					detach(get().validateActive());
				} catch {
					if (isCurrentIdentity(epoch)) {
						apply({
							serverUrl: sessionController.serverUrl,
							identity: sessionController.activeServer() === undefined ? "onboarding" : "anonymous",
							expiry: "valid",
							setupRequired: false,
							denied: false,
						});
					}
				} finally {
					if (hydrateGeneration === generation) {
						apply({ hydrated: true });
						hydrateInFlight = undefined;
					}
				}
			})();
			return hydrateInFlight;
		},

		retryHydration: () => {
			if (get().hydrated) return Promise.resolve();
			hydrateInFlight = undefined;
			return get().hydrate();
		},

		validateActive: async () => {
			const epoch = identityEpoch;
			const controller = new AbortController();
			validationController?.abort();
			validationController = controller;
			apply({ errorMessage: undefined });
			if (isInsecureHttpUrl(sessionController.serverUrl ?? "")) {
				apply({ availability: "unreachable", user: undefined, activeProfile: undefined });
				return;
			}
			const serverUrl = sessionController.serverUrl;
			if (serverUrl !== undefined) {
				// A saved server can become unreachable by contract too (a server rollback): refuse
				// it with the same reason as a connect instead of a generic "unavailable".
				const contractError = contractErrorMessage(await contractVerdictOf(createProbeClient(serverUrl), controller.signal));
				if (!isCurrentIdentity(epoch) || controller.signal.aborted) return;
				if (contractError !== undefined) {
					apply({ availability: "unreachable", errorMessage: contractError, user: undefined, activeProfile: undefined });
					return;
				}
			}
			try {
				const derived = await deriveSessionState(controller.signal);
				if (!isCurrentIdentity(epoch) || controller.signal.aborted) return;
				apply({
					user: derived.user,
					activeProfile: derived.activeProfile,
					identity: derived.identity,
					expiry: "valid",
					availability: "reachable",
					setupRequired: false,
					denied: false,
				});
			} catch (error) {
				if (!isCurrentIdentity(epoch) || controller.signal.aborted) return;
				const kind = classifyAuthError(error);
				if (kind === "profile-required") {
					apply({
						identity: "profileRequired",
						expiry: "valid",
						availability: "reachable",
						setupRequired: false,
						denied: false,
						user: undefined,
						activeProfile: undefined,
					});
					return;
				}
				if (kind === "expired") {
					apply({ expiry: "expired", availability: "reachable", denied: false });
					return;
				}
				if (kind === "denied") {
					apply({
						denied: true,
						expiry: "valid",
						availability: "reachable",
						setupRequired: false,
						user: undefined,
						activeProfile: undefined,
					});
					return;
				}
				// A network failure leaves the cached identity unusable for presentation: the
				// unavailable server is shown instead of a stale profile. A previous denial stays
				// sticky until the server answers again or the user explicitly changes session.
				const availability = availabilityForError(error);
				apply({
					availability,
					...(availability === "unreachable" && isTlsCertificateError(error) ? { errorMessage: t().errorCertificate() } : {}),
					user: undefined,
					activeProfile: undefined,
				});
			}
		},

		setNetInfoOnline: (online) => {
			const previous = get().availability;
			const availability = reduceAvailability(previous, { type: "netinfo", online });
			if (availability === previous) return;
			apply({ availability });
			const state = get();
			if (
				previous === "offline" &&
				availability === "unknown" &&
				state.expiry === "valid" &&
				(state.identity === "ready" || state.identity === "profileRequired")
			) {
				detach(get().validateActive());
			}
		},

		connect: async (rawUrl) => {
			const inspected = inspectServerUrl(rawUrl);
			if (!("url" in inspected)) {
				apply({
					errorMessage: inspected.problem === "insecure_http" ? t().connectHttpsRequired() : t().connectInvalidAddress(),
				});
				return false;
			}
			const url = inspected.url;
			apply({ errorMessage: undefined });
			const epoch = bumpIdentityEpoch();
			let serverAnswered = false;
			try {
				const probe = createProbeClient(url);
				const setup = await probe.setup.get();
				serverAnswered = true;
				if (!isCurrentIdentity(epoch)) return false;
				// A server too old for this build, or one that dropped this build's contract,
				// answers setup but refuses every versioned request after it: refuse it with
				// the reason instead of saving a dead server.
				const contractError = contractErrorMessage(await contractVerdictOf(probe));
				if (!isCurrentIdentity(epoch)) return false;
				if (contractError !== undefined) {
					apply({ errorMessage: contractError });
					return false;
				}
				await deviceNotificationBridge().releasePushRegistration(sessionController.activeServer()?.id);
				if (!isCurrentIdentity(epoch)) return false;
				await sessionController.addServer(url);
				if (!isCurrentIdentity(epoch)) return false;
				apply({
					serverUrl: url,
					identity: "anonymous",
					setupRequired: setup.required,
					expiry: "valid",
					availability: "reachable",
					denied: false,
					user: undefined,
					activeProfile: undefined,
					profiles: [],
				});
				return true;
			} catch (error) {
				// A failure after the probe answered (for example the local save in addServer) is not an
				// unreachable server; only a failed probe earns the unreachable message. The release
				// runs after the probe, so only then is there a registration to restore.
				if (isCurrentIdentity(epoch)) {
					if (serverAnswered) await restorePushAfterFailedSave(epoch);
					apply({
						errorMessage: connectErrorMessage(error, serverAnswered),
						availability: availabilityForError(error),
					});
				}
				return false;
			}
		},

		login: async (email, password) => {
			apply({ errorMessage: undefined });
			if (isInsecureHttpUrl(sessionController.serverUrl ?? "")) {
				apply({ errorMessage: t().connectHttpsRequired() });
				return;
			}
			const epoch = bumpIdentityEpoch();
			try {
				const response = await reelvault.auth.login({ email, password });
				if (!isCurrentIdentity(epoch)) return;
				if (response.twoFactorRedirect) {
					apply({ totpRequired: true });
					return;
				}
				await sessionController.ensureSessionToken(response.token);
				if (!isCurrentIdentity(epoch)) return;
				await sessionController.setUserLabel(email);
				const derived = await deriveOutcomeOrProfileRequired();
				if (!isCurrentIdentity(epoch)) return;
				if (derived !== null) {
					apply({
						user: derived.user,
						activeProfile: derived.activeProfile,
						identity: derived.identity,
						expiry: "valid",
						availability: "reachable",
						setupRequired: false,
						denied: false,
						totpRequired: false,
					});
				} else apply({ errorMessage: t().sessionConfirmFailed() });
			} catch (error) {
				if (isCurrentIdentity(epoch)) apply({ errorMessage: describeError(error) });
			}
		},

		register: async (username, email, password) => {
			apply({ errorMessage: undefined });
			if (isInsecureHttpUrl(sessionController.serverUrl ?? "")) {
				apply({ errorMessage: t().connectHttpsRequired() });
				return;
			}
			const epoch = bumpIdentityEpoch();
			try {
				const response = await reelvault.auth.register({ username, email, password });
				if (!isCurrentIdentity(epoch)) return;
				if (response.token !== null) await sessionController.ensureSessionToken(response.token);
				if (!isCurrentIdentity(epoch)) return;
				await sessionController.setUserLabel(username);
				const derived = await deriveOutcomeOrProfileRequired();
				if (!isCurrentIdentity(epoch)) return;
				if (derived !== null) {
					apply({
						user: derived.user,
						activeProfile: derived.activeProfile,
						identity: derived.identity,
						expiry: "valid",
						availability: "reachable",
						setupRequired: false,
						denied: false,
					});
				} else apply({ errorMessage: t().sessionConfirmFailed() });
			} catch (error) {
				if (isCurrentIdentity(epoch)) apply({ errorMessage: describeError(error) });
			}
		},

		verifyTotp: async (code) => {
			apply({ errorMessage: undefined });
			if (isInsecureHttpUrl(sessionController.serverUrl ?? "")) {
				apply({ errorMessage: t().connectHttpsRequired() });
				return;
			}
			const epoch = bumpIdentityEpoch();
			try {
				const result = await reelvault.auth.verifyTwoFactor({ method: "totp", code });
				if (!isCurrentIdentity(epoch)) return;
				if (result.token === null) {
					apply({ errorMessage: t().totpInvalidCode() });
					return;
				}
				await sessionController.ensureSessionToken(result.token);
				if (!isCurrentIdentity(epoch)) return;
				const derived = await deriveOutcomeOrProfileRequired();
				if (!isCurrentIdentity(epoch)) return;
				if (derived !== null) {
					apply({
						user: derived.user,
						activeProfile: derived.activeProfile,
						identity: derived.identity,
						expiry: "valid",
						availability: "reachable",
						setupRequired: false,
						denied: false,
						totpRequired: false,
					});
				} else apply({ errorMessage: t().sessionConfirmFailed() });
			} catch (error) {
				if (isCurrentIdentity(epoch)) apply({ errorMessage: describeError(error) });
			}
		},

		adoptToken: async (token) => {
			const epoch = bumpIdentityEpoch();
			await sessionController.ensureSessionToken(token);
			if (!isCurrentIdentity(epoch)) return false;
			const derived = await deriveOutcomeOrProfileRequired();
			if (!isCurrentIdentity(epoch)) return false;
			if (derived !== null) {
				apply({
					user: derived.user,
					activeProfile: derived.activeProfile,
					identity: derived.identity,
					expiry: "valid",
					availability: "reachable",
					setupRequired: false,
					denied: false,
					errorMessage: undefined,
				});
				return true;
			}
			apply({ errorMessage: t().sessionConfirmFailed() });
			return false;
		},

		redeemQuickConnect: async (code) => {
			apply({ errorMessage: undefined });
			const epoch = identityEpoch;
			let adoptEpoch: number | undefined;
			try {
				const response = await reelvault.auth.redeemQuickConnect(code);
				if (!isCurrentIdentity(epoch)) return false;
				const adoption = get().adoptToken(response.token);
				// adoptToken bumps the epoch synchronously before its first await, so this is its epoch.
				adoptEpoch = identityEpoch;
				const adopted = await adoption;
				return adopted && selectSignedIn(get());
			} catch (error) {
				const stale = adoptEpoch === undefined ? !isCurrentIdentity(epoch) : identityEpoch !== adoptEpoch;
				if (stale) return false;
				const needsSignIn = kindRequiredByServerCode(serverCodeOf(error)) === "pair" && !selectSignedIn(get());
				apply({ errorMessage: needsSignIn ? t().quickConnectNeedsSignIn() : describeError(error) });
				return false;
			}
		},

		approveQuickConnect: async (code) => {
			try {
				const result = await reelvault.auth.authorizeQuickConnect(code);
				return result.success ? { status: "approved" } : { status: "failed" };
			} catch (error) {
				if (kindRequiredByServerCode(serverCodeOf(error)) !== "redeem") return approvalFailure(error);
				const decision = decideQuickConnectScan({
					payload: { kind: "redeem", code },
					signedIn: selectSignedIn(get()),
					currentServer: get().serverUrl,
				});
				if (decision !== "redeem") return { status: "notice", text: quickConnectNotice(decision) ?? describeError(error) };
				return (await get().redeemQuickConnect(code)) ? { status: "signed-in" } : { status: "failed" };
			}
		},

		selectProfile: async (profileId, pin) => {
			apply({ errorMessage: undefined });
			const epoch = bumpIdentityEpoch();
			let profileSaved = false;
			try {
				const response = await reelvault.profiles.switch(pin !== undefined && pin.length > 0 ? { profileId, pin } : { profileId });
				if (!isCurrentIdentity(epoch)) return false;
				await sessionController.setProfile(profileId, response.unlockToken);
				if (!isCurrentIdentity(epoch)) return false;
				profileSaved = true;
				const derived = await deriveSessionState();
				if (!isCurrentIdentity(epoch)) return false;
				apply({
					user: derived.user,
					activeProfile: derived.activeProfile,
					identity: derived.identity,
					expiry: "valid",
					availability: "reachable",
					setupRequired: false,
					denied: false,
				});
				return true;
			} catch (error) {
				if (!isCurrentIdentity(epoch)) return false;
				if (profileSaved) {
					// The jar already carries the new profile, so the store must not keep presenting the old one:
					// re-derive against the saved cookies and let that outcome (ready on the new profile, or a
					// non-ready status) replace the previous identity instead of leaving the two apart.
					await get().validateActive();
					if (!isCurrentIdentity(epoch)) return false;
					const current = get();
					if (current.status === "ready" && current.activeProfile?.id === profileId) return true;
				}
				apply({ errorMessage: describeError(error) });
				return false;
			}
		},

		switchServer: async (serverId) => {
			apply({ errorMessage: undefined });
			if (!sessionController.listServers().some((server) => server.id === serverId)) {
				apply({ errorMessage: t().serverSwitchFailed() });
				return;
			}
			const epoch = bumpIdentityEpoch();
			await deviceNotificationBridge().releasePushRegistration(sessionController.activeServer()?.id);
			if (!isCurrentIdentity(epoch)) return;
			let switched: boolean;
			try {
				switched = await sessionController.switchServer(serverId);
			} catch (error) {
				await restorePushAfterFailedSave(epoch);
				throw error;
			}
			if (!isCurrentIdentity(epoch)) return;
			if (!switched) {
				await restorePushAfterFailedSave(epoch);
				apply({ errorMessage: t().serverSwitchFailed() });
				return;
			}
			apply({
				serverUrl: sessionController.serverUrl,
				identity: storedIdentity(),
				expiry: "valid",
				availability: "unknown",
				setupRequired: false,
				denied: false,
				user: undefined,
				activeProfile: undefined,
				profiles: [],
				errorMessage: undefined,
			});
			await get().validateActive();
		},

		removeServer: async (serverId) => {
			apply({ errorMessage: undefined });
			const removesActive = sessionController.activeServer()?.id === serverId;
			const epoch = removesActive ? bumpIdentityEpoch() : identityEpoch;
			if (removesActive) await deviceNotificationBridge().releasePushRegistration(serverId);
			if (removesActive && !isCurrentIdentity(epoch)) return;
			try {
				await sessionController.removeServer(serverId);
			} catch (error) {
				if (removesActive) await restorePushAfterFailedSave(epoch);
				throw error;
			}
			dropQueryServer(serverId);
			dropServerClient(serverId);
			if (!removesActive) return;
			if (!isCurrentIdentity(epoch)) return;
			const remaining = sessionController.activeServer();
			if (remaining === undefined) {
				apply({
					identity: "onboarding",
					availability: "unknown",
					expiry: "valid",
					setupRequired: false,
					denied: false,
					serverUrl: undefined,
					user: undefined,
					activeProfile: undefined,
					profiles: [],
					totpRequired: false,
				});
				return;
			}
			apply({
				identity: storedIdentity(),
				expiry: "valid",
				availability: "unknown",
				setupRequired: false,
				denied: false,
				serverUrl: remaining.serverUrl,
				user: undefined,
				activeProfile: undefined,
				profiles: [],
				totpRequired: false,
			});
			await get().validateActive();
		},

		logout: async () => {
			const identity = sessionController.identity;
			const epoch = bumpIdentityEpoch();
			const activeServerId = sessionController.activeServer()?.id;
			await deviceNotificationBridge().releasePushRegistration(activeServerId);
			if (!isCurrentIdentity(epoch)) return;
			let serverLogoutFailed = false;
			try {
				await reelvault.auth.logout();
			} catch {
				serverLogoutFailed = true;
				noop();
			}
			if (!isCurrentIdentity(epoch)) return;
			try {
				await sessionController.clearSession();
			} catch (error) {
				if (serverLogoutFailed) {
					// The server session may still live, so restoring its push registration is meaningful.
					await restorePushAfterFailedSave(epoch);
				} else if (isCurrentIdentity(epoch)) {
					// The server already ended this session: restoring would register the device with
					// dead cookies (and its 401 would revoke the session mid-action). The release is
					// final instead, so no later failed save can revive the retired target either.
					await deviceNotificationBridge().releasePushRegistration(activeServerId, { final: true });
				}
				throw error;
			}
			if (!isCurrentIdentity(epoch)) return;
			dropQueryIdentity(identity);
			// The jar identity and the state identity can diverge (the state may present a
			// derived profile the jar has no cookie for); the cache is keyed by the state
			// identity, so that client must be dropped too or a re-login revives it.
			dropQueryIdentity(identityOfState(get()));
			apply({
				identity: "anonymous",
				expiry: "valid",
				setupRequired: false,
				denied: false,
				availability: "unknown",
				user: undefined,
				activeProfile: undefined,
				profiles: [],
				totpRequired: false,
				errorMessage: undefined,
			});
		},

		revokeSession: (status) => {
			const identity = sessionController.identity;
			// Bumped first, so an action started before the revocation cannot write its result over the ended session.
			bumpIdentityEpoch();
			const serverId = sessionController.activeServer()?.id;
			if (status === "sessionExpired") {
				apply({ expiry: "expired", availability: "reachable", denied: false, totpRequired: false });
			} else {
				apply({
					identity: "anonymous",
					expiry: "valid",
					setupRequired: false,
					denied: false,
					user: undefined,
					activeProfile: undefined,
					profiles: [],
					totpRequired: false,
				});
			}
			// The session is already announced as ended, so a failed write must not roll the jar back.
			// The await attaches at once: a locked secure store rejects within microtasks, before
			// detach would get to report it.
			detach(
				(async (): Promise<void> => {
					try {
						await sessionController.clearSession({
							rollbackOnFailure: false,
							// Every revoke is a server-forced clear (401 or realtime auth revocation); a user
							// sign-out goes through logout() and drops the outbox profile instead.
							retainOutboxProfile: true,
						});
					} catch (error: unknown) {
						console.warn("Failed to clear the revoked session", error);
					}
				})(),
			);
			dropQueryIdentity(identity);
			// As in logout, also drop the state-presented identity: the cache is keyed by
			// it, and the jar identity may not carry the derived profile.
			dropQueryIdentity(identityOfState(get()));
			// The drop runs after the apply above, so without this the registry stays on the
			// anonymous client while the state still presents the dropped identity (an expired
			// session keeps its profile): re-activating makes the fresh client current before a
			// re-login with the same profile reuses it.
			activateQueryIdentity(identityOfState(get()));
			if (status === "sessionExpired" && serverId !== undefined) {
				detach(deviceNotificationBridge().releasePushRegistration(serverId, { final: true }));
			}
		},

		refresh: async () => {
			const state = get();
			if (isDegraded(state.availability)) {
				await get().validateActive();
				return;
			}
			if (state.identity !== "ready" || state.expiry !== "valid") return;
			const epoch = identityEpoch;
			try {
				const derived = await deriveSessionState();
				if (!isCurrentIdentity(epoch)) return;
				const current = get();
				if (current.identity !== "ready" || current.expiry !== "valid") return;
				apply({
					user: derived.user,
					activeProfile: derived.activeProfile,
					identity: derived.identity,
					expiry: "valid",
					availability: "reachable",
					setupRequired: false,
					denied: false,
				});
			} catch (error) {
				if (!isCurrentIdentity(epoch)) return;
				const current = get();
				if (current.identity !== "ready" || current.expiry !== "valid") return;
				const kind = classifyAuthError(error);
				if (kind === "profile-required") {
					apply({
						identity: "profileRequired",
						expiry: "valid",
						availability: "reachable",
						setupRequired: false,
						denied: false,
						user: undefined,
						activeProfile: undefined,
					});
					return;
				}
				if (kind === "expired") {
					apply({ expiry: "expired", availability: "reachable", denied: false });
					return;
				}
				if (kind === "denied") {
					apply({
						denied: true,
						availability: "reachable",
						setupRequired: false,
						user: undefined,
						activeProfile: undefined,
					});
					return;
				}
				const availability = availabilityForError(error);
				apply({
					availability,
					...(availability === "unreachable" && isTlsCertificateError(error) ? { errorMessage: t().errorCertificate() } : {}),
				});
			}
		},

		clearError: () => {
			apply({ errorMessage: undefined });
		},
	};
});

export function selectSignedIn(state: Pick<SessionState, "identity" | "expiry">): boolean {
	return state.expiry === "valid" && (state.identity === "ready" || state.identity === "profileRequired");
}

export function quickConnectNotice(decision: QuickConnectScanDecision): string | undefined {
	const messages = t();
	const notices: Record<QuickConnectScanDecision, string | undefined> = {
		redeem: undefined,
		approve: messages.quickConnectApproveInSettings(),
		"needs-login": messages.quickConnectNeedsSignIn(),
		"already-signed-in": messages.quickConnectAlreadySignedIn(),
		"other-server": messages.quickConnectOtherServer(),
		invalid: messages.quickConnectInvalidCode(),
	};
	return notices[decision];
}

export function quickConnectStartErrorMessage(error: unknown): string {
	if (error instanceof NetworkError || error instanceof TimeoutError) return t().errorNetwork();
	if (error instanceof ReelVaultError) {
		if (error.status === 429) return t().quickConnectRateLimited();
		if (error.code === ERROR_CODES.quickConnectCodeGenerationFailed) return t().quickConnectStartFailed();
	}
	return t().errorGeneric();
}
