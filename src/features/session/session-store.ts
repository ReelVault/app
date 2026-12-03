import { ReelVaultError } from "@reelvault/sdk/client";
import type { AuthProfile, AuthUser, Profile } from "@reelvault/sdk/common";
import { create } from "zustand";
import { resetQueryCache } from "@/client/queries/query-client";
import { createProbeClient, reelvault, sessionController, setUnauthorizedHandler } from "@/client/runtime";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { normalizeServerUrl } from "@/lib/server-url";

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
	adoptToken: (token: string) => Promise<void>;
	redeemQuickConnect: (code: string) => Promise<void>;
	selectProfile: (profileId: string, pin?: string) => Promise<boolean>;
	switchServer: (serverId: string) => Promise<void>;
	logout: () => Promise<void>;
	refresh: () => Promise<void>;
	clearError: () => void;
}

function isProfileRequiredError(error: unknown): boolean {
	return error instanceof ReelVaultError && error.status === 401 && error.code === "auth.profile_required";
}

function isUnauthorizedError(error: unknown): boolean {
	return error instanceof ReelVaultError && error.status === 401 && !isProfileRequiredError(error);
}

function describeError(error: unknown): string {
	if (error instanceof ReelVaultError) {
		if (error.code === "profile.pin_invalid") {
			const attempts = error.params?.attemptsRemaining;
			if (typeof attempts === "number") return t().pinIncorrectAttempts(attempts);
			return t().pinIncorrect();
		}
		if (error.code === "profile.kids_switch_locked") {
			return t().kidsSwitchLocked();
		}
		const details = error.data;
		if (typeof details === "object" && details !== null && "message" in details && typeof details.message === "string") {
			return details.message;
		}
		return error.message;
	}
	if (error instanceof Error) return error.message;
	return "Nieznany błąd";
}

async function deriveSessionState(): Promise<SessionOutcome> {
	const session = await reelvault.me.get();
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

export const useSessionStore = create<SessionState>()((set, get) => ({
	status: "boot",
	hydrated: false,
	serverUrl: undefined,
	user: undefined,
	profiles: [],
	activeProfile: undefined,
	totpRequired: false,
	errorMessage: undefined,

	hydrate: async () => {
		if (get().hydrated) return;
		setUnauthorizedHandler(() => {
			const status = useSessionStore.getState().status;
			if (status !== "ready" && status !== "profileRequired") return;
			if (sessionController.activeServer() === undefined || sessionController.getCookieHeader() === undefined) return;
			detach(sessionController.clearSession());
			resetQueryCache();
			useSessionStore.setState({ status: "sessionExpired", totpRequired: false });
		});
		try {
			await sessionController.hydrate();
			set({ serverUrl: sessionController.serverUrl });
			if (sessionController.activeServer() === undefined) {
				set({ status: "onboarding" });
				return;
			}
			await get().validateActive();
		} catch {
			set({ status: sessionController.activeServer() === undefined ? "onboarding" : "anonymous" });
		} finally {
			set({ hydrated: true });
		}
	},

	validateActive: async () => {
		set({ errorMessage: undefined });
		try {
			const derived = await deriveSessionState();
			set(derived);
		} catch (error) {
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
			set({ errorMessage: "Podaj poprawny adres serwera, np. http://192.168.1.10:3030" });
			return false;
		}
		set({ errorMessage: undefined });
		try {
			const probe = createProbeClient(url);
			const setup = await probe.setup.getStatus();
			await sessionController.addServer(url);
			set({
				serverUrl: url,
				status: setup.required ? "setupRequired" : "anonymous",
				user: undefined,
				activeProfile: undefined,
				profiles: [],
			});
			return true;
		} catch {
			set({ errorMessage: "Nie udało się połączyć z serwerem. Sprawdź adres i sieć." });
			return false;
		}
	},

	login: async (email, password) => {
		set({ errorMessage: undefined });
		try {
			const response = await reelvault.auth.login({ email, password });
			if (response.twoFactorRedirect) {
				set({ totpRequired: true });
				return;
			}
			await sessionController.ensureSessionToken(response.token);
			await sessionController.setUserLabel(email);
			const derived = await deriveOutcomeOrProfileRequired();
			if (derived !== null) set({ ...derived, totpRequired: false });
			else set({ errorMessage: "Nie udało się potwierdzić sesji" });
		} catch (error) {
			set({ errorMessage: describeError(error) });
		}
	},

	register: async (username, email, password) => {
		set({ errorMessage: undefined });
		try {
			const response = await reelvault.auth.register({ username, email, password });
			if (response.token !== null) await sessionController.ensureSessionToken(response.token);
			await sessionController.setUserLabel(username);
			const derived = await deriveOutcomeOrProfileRequired();
			if (derived !== null) set(derived);
			else set({ errorMessage: "Nie udało się potwierdzić sesji" });
		} catch (error) {
			set({ errorMessage: describeError(error) });
		}
	},

	verifyTotp: async (code) => {
		set({ errorMessage: undefined });
		try {
			const result = await reelvault.auth.verifyTotp(code);
			if (result.token === null) {
				set({ errorMessage: "Nieprawidłowy kod weryfikacji" });
				return;
			}
			await sessionController.ensureSessionToken(result.token);
			const derived = await deriveOutcomeOrProfileRequired();
			set({ ...(derived ?? PROFILE_REQUIRED), totpRequired: false });
		} catch (error) {
			set({ errorMessage: describeError(error) });
		}
	},

	adoptToken: async (token) => {
		await sessionController.ensureSessionToken(token);
		const derived = await deriveOutcomeOrProfileRequired();
		if (derived !== null) set({ ...derived, errorMessage: undefined });
		else set({ errorMessage: "Nie udało się potwierdzić sesji" });
	},

	redeemQuickConnect: async (code) => {
		set({ errorMessage: undefined });
		try {
			const response = await reelvault.auth.quickConnectRedeem(code);
			await get().adoptToken(response.token);
		} catch (error) {
			set({ errorMessage: describeError(error) });
		}
	},

	selectProfile: async (profileId, pin) => {
		set({ errorMessage: undefined });
		try {
			const response = await reelvault.profiles.switch(pin !== undefined && pin.length > 0 ? { profileId, pin } : { profileId });
			const widened = response as typeof response & { unlockToken?: string | undefined };
			await sessionController.setProfile(profileId, widened.unlockToken);
			resetQueryCache();
			const derived = await deriveSessionState();
			set(derived);
			return true;
		} catch (error) {
			set({ errorMessage: describeError(error) });
			return false;
		}
	},

	switchServer: async (serverId) => {
		set({ errorMessage: undefined });
		const switched = await sessionController.switchServer(serverId);
		if (!switched) {
			set({ errorMessage: "Nie udało się przełączyć serwera" });
			return;
		}
		resetQueryCache();
		set({ serverUrl: sessionController.serverUrl, user: undefined, activeProfile: undefined, profiles: [], errorMessage: undefined });
		await get().validateActive();
	},

	logout: async () => {
		try {
			await reelvault.auth.logout();
		} catch {
			noop();
		}
		await sessionController.clearSession();
		resetQueryCache();
		set({ status: "anonymous", user: undefined, activeProfile: undefined, profiles: [], totpRequired: false, errorMessage: undefined });
	},

	refresh: async () => {
		if (get().status !== "ready") return;
		try {
			const derived = await deriveSessionState();
			if (get().status === "ready") set(derived);
		} catch (error) {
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
