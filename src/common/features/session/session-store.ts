import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import type { AuthProfile, AuthUser, Profile } from "@reelvault/sdk/common";
import { create } from "zustand";
import { resetQueryCache } from "@/common/api/queries/query-client";
import { bootClient, createProbeClient, reelvault, sessionController, setUnauthorizedHandler } from "@/common/api/runtime";
import { deviceNotificationBridge } from "@/common/features/notifications/device-bridge";
import {
	decideQuickConnectScan,
	kindRequiredByServerCode,
	type QuickConnectScanDecision,
} from "@/common/features/session/quick-connect-payload";
import { translateError, translateKnownServerError } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { normalizeServerUrl } from "@/common/lib/server-url";

type QuickConnectApproval = { status: "approved" } | { status: "signed-in" } | { status: "failed" } | { status: "notice"; text: string };

type SessionStatus =
	| "boot"
	| "onboarding"
	| "setupRequired"
	| "anonymous"
	| "profileRequired"
	| "ready"
	| "serverUnreachable"
	| "sessionExpired";

type SessionOutcome = Pick<SessionState, "user" | "activeProfile" | "status">;

interface SessionState {
	status: SessionStatus;
	hydrated: boolean;
	serverUrl: string | undefined;
	user: AuthUser | undefined;
	profiles: Profile[];
	activeProfile: AuthProfile | undefined;
	totpRequired: boolean;
	errorMessage: string | undefined;

	hydrate: () => Promise<void>;
	validateActive: () => Promise<void>;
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

function isProfileRequiredError(error: unknown): boolean {
	return error instanceof ReelVaultError && error.status === 401 && error.code === "auth.profile_required";
}

function isUnauthorizedError(error: unknown): boolean {
	return error instanceof ReelVaultError && error.status === 401 && !isProfileRequiredError(error);
}

function serverCodeOf(error: unknown): string | undefined {
	return error instanceof ReelVaultError ? error.code : undefined;
}

function describeError(error: unknown): string {
	return translateError(error);
}

function approvalFailure(error: unknown): QuickConnectApproval {
	if (error instanceof NetworkError || error instanceof TimeoutError) return { status: "notice", text: t().errorNetwork() };
	const text = translateKnownServerError(error);
	return text === undefined ? { status: "failed" } : { status: "notice", text };
}

async function deriveSessionState(): Promise<SessionOutcome> {
	const session = await bootClient.me.get();
	const activeProfile = session.profile ?? undefined;
	return {
		user: session.user ?? undefined,
		activeProfile,
		status: activeProfile ? "ready" : "profileRequired",
	};
}

function toAnonymousState() {
	return {
		status: "anonymous" as const,
		user: undefined,
		activeProfile: undefined,
		profiles: [],
		totpRequired: false,
	};
}

const PROFILE_REQUIRED: SessionOutcome = {
	user: undefined,
	activeProfile: undefined,
	status: "profileRequired",
};

function deriveOutcomeOrProfileRequired(): Promise<SessionOutcome | null> {
	return deriveSessionState().catch((error: unknown) => (isProfileRequiredError(error) ? PROFILE_REQUIRED : null));
}

/**
 * Identity epoch: bumped whenever the active server, account or profile may have changed.
 * An async ending captured the epoch before its await and applies its result only while the
 * epoch is unchanged, so a slow derive from the previous server or profile cannot overwrite
 * the identity that replaced it (the store set, not the request, is what races).
 */
let identityEpoch = 0;

function bumpIdentityEpoch() {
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

export const useSessionStore = create<SessionState>()((set, get) => ({
	status: "boot",
	hydrated: false,
	serverUrl: undefined,
	user: undefined,
	profiles: [],
	activeProfile: undefined,
	totpRequired: false,
	errorMessage: undefined,

	hydrate: () => {
		if (get().hydrated) return Promise.resolve();
		hydrateInFlight ??= (async () => {
			const epoch = bumpIdentityEpoch();
			setUnauthorizedHandler((requestUrl) => {
				// A 401 still in flight from a server we already switched away from must not end the new session.
				if (requestUrl.startsWith("http") && !sessionController.isSameOrigin(requestUrl)) return;
				const status = useSessionStore.getState().status;
				if (status !== "ready" && status !== "profileRequired") return;
				const serverId = sessionController.activeServer()?.id;
				if (serverId === undefined || sessionController.getCookieHeader() === undefined) return;
				useSessionStore.getState().revokeSession("sessionExpired");
			});
			try {
				await sessionController.hydrate();
				if (!isCurrentIdentity(epoch)) return;
				set({ serverUrl: sessionController.serverUrl });
				if (sessionController.activeServer() === undefined) {
					set({ status: "onboarding" });
					return;
				}
				await get().validateActive();
			} catch {
				if (isCurrentIdentity(epoch)) {
					set({ status: sessionController.activeServer() === undefined ? "onboarding" : "anonymous" });
				}
			} finally {
				set({ hydrated: true });
				hydrateInFlight = undefined;
			}
		})();
		return hydrateInFlight;
	},

	validateActive: async () => {
		const epoch = identityEpoch;
		set({ errorMessage: undefined });
		try {
			const derived = await deriveSessionState();
			if (!isCurrentIdentity(epoch)) return;
			set(derived);
		} catch (error) {
			if (!isCurrentIdentity(epoch)) return;
			if (isProfileRequiredError(error)) {
				set(PROFILE_REQUIRED);
				return;
			}
			if (isUnauthorizedError(error)) {
				set(toAnonymousState());
				return;
			}
			set({ status: "serverUnreachable", user: undefined, activeProfile: undefined });
		}
	},

	connect: async (rawUrl) => {
		const url = normalizeServerUrl(rawUrl);
		if (url === undefined) {
			set({ errorMessage: t().connectInvalidAddress() });
			return false;
		}
		set({ errorMessage: undefined });
		const epoch = bumpIdentityEpoch();
		let serverAnswered = false;
		try {
			const probe = createProbeClient(url);
			const setup = await probe.setup.get();
			serverAnswered = true;
			if (!isCurrentIdentity(epoch)) return false;
			await deviceNotificationBridge().releasePushRegistration(sessionController.activeServer()?.id);
			if (!isCurrentIdentity(epoch)) return false;
			await sessionController.addServer(url);
			if (!isCurrentIdentity(epoch)) return false;
			set({
				serverUrl: url,
				status: setup.required ? "setupRequired" : "anonymous",
				user: undefined,
				activeProfile: undefined,
				profiles: [],
			});
			return true;
		} catch {
			// A failure after the probe answered (for example the local save in addServer) is not an
			// unreachable server; only a failed probe earns the unreachable message. The release
			// runs after the probe, so only then is there a registration to restore.
			if (isCurrentIdentity(epoch)) {
				if (serverAnswered) await restorePushAfterFailedSave(epoch);
				set({ errorMessage: serverAnswered ? t().errorGeneric() : t().connectUnreachable() });
			}
			return false;
		}
	},

	login: async (email, password) => {
		set({ errorMessage: undefined });
		const epoch = bumpIdentityEpoch();
		try {
			const response = await reelvault.auth.login({ email, password });
			if (!isCurrentIdentity(epoch)) return;
			if (response.twoFactorRedirect) {
				set({ totpRequired: true });
				return;
			}
			await sessionController.ensureSessionToken(response.token);
			if (!isCurrentIdentity(epoch)) return;
			await sessionController.setUserLabel(email);
			const derived = await deriveOutcomeOrProfileRequired();
			if (!isCurrentIdentity(epoch)) return;
			if (derived !== null) set({ ...derived, totpRequired: false });
			else set({ errorMessage: t().sessionConfirmFailed() });
		} catch (error) {
			if (isCurrentIdentity(epoch)) set({ errorMessage: describeError(error) });
		}
	},

	register: async (username, email, password) => {
		set({ errorMessage: undefined });
		const epoch = bumpIdentityEpoch();
		try {
			const response = await reelvault.auth.register({ username, email, password });
			if (!isCurrentIdentity(epoch)) return;
			if (response.token !== null) await sessionController.ensureSessionToken(response.token);
			if (!isCurrentIdentity(epoch)) return;
			await sessionController.setUserLabel(username);
			const derived = await deriveOutcomeOrProfileRequired();
			if (!isCurrentIdentity(epoch)) return;
			if (derived !== null) set(derived);
			else set({ errorMessage: t().sessionConfirmFailed() });
		} catch (error) {
			if (isCurrentIdentity(epoch)) set({ errorMessage: describeError(error) });
		}
	},

	verifyTotp: async (code) => {
		set({ errorMessage: undefined });
		const epoch = bumpIdentityEpoch();
		try {
			const result = await reelvault.auth.verifyTwoFactor({ method: "totp", code });
			if (!isCurrentIdentity(epoch)) return;
			if (result.token === null) {
				set({ errorMessage: t().totpInvalidCode() });
				return;
			}
			await sessionController.ensureSessionToken(result.token);
			if (!isCurrentIdentity(epoch)) return;
			const derived = await deriveOutcomeOrProfileRequired();
			if (!isCurrentIdentity(epoch)) return;
			if (derived !== null) set({ ...derived, totpRequired: false });
			else set({ errorMessage: t().sessionConfirmFailed() });
		} catch (error) {
			if (isCurrentIdentity(epoch)) set({ errorMessage: describeError(error) });
		}
	},

	adoptToken: async (token) => {
		const epoch = bumpIdentityEpoch();
		await sessionController.ensureSessionToken(token);
		if (!isCurrentIdentity(epoch)) return false;
		const derived = await deriveOutcomeOrProfileRequired();
		if (!isCurrentIdentity(epoch)) return false;
		if (derived !== null) {
			set({ ...derived, errorMessage: undefined });
			return true;
		}
		set({ errorMessage: t().sessionConfirmFailed() });
		return false;
	},

	redeemQuickConnect: async (code) => {
		set({ errorMessage: undefined });
		const epoch = identityEpoch;
		let adoptEpoch: number | undefined;
		try {
			const response = await reelvault.auth.quickConnectRedeem(code);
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
			set({ errorMessage: needsSignIn ? t().quickConnectNeedsSignIn() : describeError(error) });
			return false;
		}
	},

	approveQuickConnect: async (code) => {
		try {
			const result = await reelvault.auth.quickConnectAuthorize(code);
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
		set({ errorMessage: undefined });
		const epoch = bumpIdentityEpoch();
		let profileSaved = false;
		try {
			const response = await reelvault.profiles.switch(pin !== undefined && pin.length > 0 ? { profileId, pin } : { profileId });
			if (!isCurrentIdentity(epoch)) return false;
			await sessionController.setProfile(profileId, response.unlockToken);
			if (!isCurrentIdentity(epoch)) return false;
			profileSaved = true;
			resetQueryCache();
			const derived = await deriveSessionState();
			if (!isCurrentIdentity(epoch)) return false;
			set(derived);
			return true;
		} catch (error) {
			if (!isCurrentIdentity(epoch)) return false;
			if (profileSaved) {
				// The jar already carries the new profile, so the store must not keep presenting the old one:
				// re-derive against the saved cookies and let that outcome (ready on the new profile, or a
				// non-ready status) replace the previous identity instead of leaving the two apart.
				await get().validateActive();
				if (!isCurrentIdentity(epoch)) return false;
				if (get().status === "ready" && get().activeProfile?.id === profileId) return true;
			}
			set({ errorMessage: describeError(error) });
			return false;
		}
	},

	switchServer: async (serverId) => {
		set({ errorMessage: undefined });
		if (!sessionController.listServers().some((server) => server.id === serverId)) {
			set({ errorMessage: t().serverSwitchFailed() });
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
			set({ errorMessage: t().serverSwitchFailed() });
			return;
		}
		resetQueryCache();
		set({ serverUrl: sessionController.serverUrl, user: undefined, activeProfile: undefined, profiles: [], errorMessage: undefined });
		await get().validateActive();
	},

	removeServer: async (serverId) => {
		set({ errorMessage: undefined });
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
		if (!removesActive) return;
		if (!isCurrentIdentity(epoch)) return;
		resetQueryCache();
		const remaining = sessionController.activeServer();
		if (remaining === undefined) {
			set({ status: "onboarding", serverUrl: undefined, user: undefined, activeProfile: undefined, profiles: [], totpRequired: false });
			return;
		}
		set({
			status: "anonymous",
			serverUrl: remaining.serverUrl,
			user: undefined,
			activeProfile: undefined,
			profiles: [],
			totpRequired: false,
		});
		await get().validateActive();
	},

	logout: async () => {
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
		resetQueryCache();
		set({ status: "anonymous", user: undefined, activeProfile: undefined, profiles: [], totpRequired: false, errorMessage: undefined });
	},

	revokeSession: (status) => {
		// Bumped first, so an action started before the revocation cannot write its result over the ended session.
		bumpIdentityEpoch();
		const serverId = sessionController.activeServer()?.id;
		if (status === "sessionExpired") {
			set({ status, totpRequired: false });
		} else {
			set({ status, user: undefined, activeProfile: undefined, profiles: [], totpRequired: false });
		}
		// The session is already announced as ended, so a failed write must not roll the jar back.
		// The await attaches at once: a locked secure store rejects within microtasks, before
		// detach would get to report it.
		detach(
			(async (): Promise<void> => {
				try {
					await sessionController.clearSession({ rollbackOnFailure: false });
				} catch (error: unknown) {
					console.warn("Failed to clear the revoked session", error);
				}
			})(),
		);
		resetQueryCache();
		if (status === "sessionExpired" && serverId !== undefined) {
			detach(deviceNotificationBridge().releasePushRegistration(serverId, { final: true }));
		}
	},

	refresh: async () => {
		if (get().status === "serverUnreachable") {
			await get().validateActive();
			return;
		}
		if (get().status !== "ready") return;
		const epoch = identityEpoch;
		try {
			const derived = await deriveSessionState();
			if (!isCurrentIdentity(epoch)) return;
			if (get().status === "ready") set(derived);
		} catch (error) {
			if (!isCurrentIdentity(epoch)) return;
			if (get().status !== "ready") return;
			if (isProfileRequiredError(error)) {
				set(PROFILE_REQUIRED);
				return;
			}
			if (isUnauthorizedError(error)) {
				set(toAnonymousState());
			}
		}
	},

	clearError: () => {
		set({ errorMessage: undefined });
	},
}));

export function selectSignedIn(state: Pick<SessionState, "status">): boolean {
	return state.status === "ready" || state.status === "profileRequired";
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
		if (error.code === "quick_connect.code_generation_failed") return t().quickConnectStartFailed();
	}
	return t().errorGeneric();
}
