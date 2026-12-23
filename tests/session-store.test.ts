import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

import { serverJarKey } from "@/common/api/storage-keys";
import type { SessionState } from "@/common/features/session/session-store";

const keychain = new Map<string, string>();
const kvEntries = new Map<string, string>();

interface RecordedRequest {
	method: string;
	url: string;
	cookie: string | null;
}

const requests: RecordedRequest[] = [];
const requestBodies: string[] = [];
let respond: (request: RecordedRequest) => Response | Promise<Response> = () => Response.json({ code: "not.found" }, { status: 404 });
let stalled = false;
let failSecureStoreWrites = false;

function urlOf(input: RequestInfo | URL): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	return input.url;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
	(input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
		new Promise<Response>((resolve, reject) => {
			const request: RecordedRequest = {
				method: init?.method ?? "GET",
				url: urlOf(input),
				cookie: new Headers(init?.headers).get("cookie"),
			};
			requests.push(request);
			requestBodies.push(typeof init?.body === "string" ? init.body : "");
			if (stalled) {
				init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
				return;
			}
			resolve(respond(request));
		}),
	{ preconnect: () => undefined },
);

await mock.module("expo-secure-store", () => ({
	WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
	getItemAsync: (key: string) => Promise.resolve(keychain.get(key) ?? null),
	setItemAsync: (key: string, value: string) => {
		if (failSecureStoreWrites) return Promise.reject(new Error("secure store locked"));
		keychain.set(key, value);
		return Promise.resolve();
	},
	deleteItemAsync: (key: string) => {
		keychain.delete(key);
		return Promise.resolve();
	},
}));

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => ({
		getString: (key: string) => kvEntries.get(key),
		set: (key: string, value: string) => {
			kvEntries.set(key, value);
		},
		remove: (key: string) => {
			kvEntries.delete(key);
		},
		getAllKeys: () => [...kvEntries.keys()],
	}),
}));

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { reelvault, sessionController } = await import("@/common/api/runtime");
const { currentQueryClient, getQueryClientForIdentity, queryClient } = await import("@/common/api/queries/query-client");
const { deriveStatus } = await import("@/common/features/session/session-facts");
const { quickConnectNotice, quickConnectStartErrorMessage, useSessionStore } = await import("@/common/features/session/session-store");
const { decideQuickConnectScan, parseQuickConnectPayload } = await import("@/common/features/session/quick-connect-payload");
const { attachPushRegistrar, createPushRegistrar, releasePushRegistration, restorePushRegistration } =
	await import("@/platforms/phone/features/notifications/push/push-registrar");
const { registerDeviceNotificationBridge } = await import("@/common/features/notifications/device-bridge");
const { t } = await import("@/common/i18n/messages");

const SERVER_A = "http://192.168.1.10:3030";
const SERVER_B = "http://192.168.1.11:3030";

afterAll(() => {
	globalThis.fetch = originalFetch;
});

function answering(bodies: Record<string, unknown>): (request: RecordedRequest) => Response {
	return (request) => {
		const body = bodies[request.url];
		return body === undefined ? Response.json({ code: "not.found" }, { status: 404 }) : Response.json(body);
	};
}

function deferredResponse(): {
	promise: Promise<Response>;
	resolve: (response: Response) => void;
	reject: (error: unknown) => void;
} {
	let settleResolve: (response: Response) => void = () => undefined;
	let settleReject: (error: unknown) => void = () => undefined;
	const promise = new Promise<Response>((resolve, reject) => {
		settleResolve = resolve;
		settleReject = reject;
	});
	return { promise, resolve: (response) => settleResolve(response), reject: (error) => settleReject(error) };
}

function deferredVoid(): {
	promise: Promise<void>;
	resolve: () => void;
	reject: (error: unknown) => void;
} {
	let settleResolve: () => void = () => undefined;
	let settleReject: (error: unknown) => void = () => undefined;
	const promise = new Promise<void>((resolve, reject) => {
		settleResolve = resolve;
		settleReject = reject;
	});
	return { promise, resolve: () => settleResolve(), reject: (error) => settleReject(error) };
}

async function waitUntil(condition: () => boolean, what: string): Promise<void> {
	for (let attempt = 0; attempt < 200; attempt += 1) {
		if (condition()) return;
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});
	}
	throw new Error(`condition never met: ${what}`);
}

async function waitForRequest(url: string): Promise<void> {
	for (let attempt = 0; attempt < 200; attempt += 1) {
		if (requests.some((request) => request.url === url)) return;
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});
	}
	throw new Error(`request never issued: ${url}`);
}

function sessionFor(userId: string, profileId: string, profileName: string): Record<string, unknown> {
	return { user: { id: userId, email: `${userId}@example.test` }, profile: { id: profileId, name: profileName } };
}

async function signIn(serverUrl: string, token: string): Promise<string> {
	const id = await sessionController.addServer(serverUrl);
	if (id === undefined) throw new Error("addServer rejected the URL");
	await sessionController.applySetCookie(`better-auth.session_token=${token}; Path=/`);
	return id;
}

/** Sets facts and the status derived from them, the way the store's own actions do. */
function setSession(patch: Partial<SessionState>): void {
	const identity = patch.identity ?? "anonymous";
	const expiry = patch.expiry ?? "valid";
	const availability = patch.availability ?? "reachable";
	const setupRequired = patch.setupRequired ?? false;
	const hydrated = patch.hydrated ?? true;
	const denied = patch.denied ?? false;
	useSessionStore.setState({
		...patch,
		identity,
		expiry,
		availability,
		setupRequired,
		denied,
		hydrated,
		status: deriveStatus({ hydrated, identity, availability, expiry, setupRequired, denied }),
	});
}

async function resetAll(): Promise<void> {
	for (const server of sessionController.listServers()) {
		await sessionController.removeServer(server.id);
	}
	requests.length = 0;
	requestBodies.length = 0;
	respond = () => Response.json({ code: "not.found" }, { status: 404 });
	stalled = false;
	failSecureStoreWrites = false;
	useSessionStore.setState({
		status: "boot",
		hydrated: false,
		identity: "onboarding",
		availability: "unknown",
		expiry: "valid",
		setupRequired: false,
		denied: false,
		serverUrl: undefined,
		user: undefined,
		profiles: [],
		activeProfile: undefined,
		totpRequired: false,
		errorMessage: undefined,
	});
}

beforeEach(resetAll);

describe("removeServer", () => {
	test("removing the active server switches the store to the remaining server and its profile", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
			[`${SERVER_B}/v1/me`]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");
		expect(idB).toBe(SERVER_B);

		await useSessionStore.getState().removeServer(idA);

		const state = useSessionStore.getState();
		expect(state.serverUrl).toBe(SERVER_B);
		expect(state.status).toBe("ready");
		expect(state.user?.id).toBe("user-b");
		expect(state.activeProfile?.id).toBe("profile-b");
		expect(sessionController.listServers().map((server) => server.serverUrl)).toEqual([SERVER_B]);
		expect(requests.at(-1)).toEqual({ method: "GET", url: `${SERVER_B}/v1/me`, cookie: "better-auth.session_token=tok-b" });
	});

	test("removing the only server moves the store to onboarding with no server and no user", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().switchServer(idA);
		expect(useSessionStore.getState().user?.id).toBe("user-a");

		await useSessionStore.getState().removeServer(idA);

		const state = useSessionStore.getState();
		expect(state.status).toBe("onboarding");
		expect(state.serverUrl).toBeUndefined();
		expect(state.user).toBeUndefined();
		expect(state.activeProfile).toBeUndefined();
		expect(sessionController.listServers()).toEqual([]);
	});

	test("removing a server that is not active leaves the active session untouched", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().switchServer(idA);
		requests.length = 0;

		await useSessionStore.getState().removeServer(idB);

		const state = useSessionStore.getState();
		expect(state.status).toBe("ready");
		expect(state.serverUrl).toBe(SERVER_A);
		expect(state.activeProfile?.id).toBe("profile-a");
		expect(requests).toEqual([]);
	});
});

describe("launch with the server unreachable", () => {
	test("a certificate failure in the background probe reports the certificate problem", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = () => {
			throw new Error("SSL peer certificate or SSH remote key was not OK");
		};

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		const state = useSessionStore.getState();
		expect(state.availability).toBe("unreachable");
		expect(state.errorMessage).toBe(t().errorCertificate());
	});

	test("hydrate mounts from storage alone, the background probe marks availability unreachable, and refresh recovers once it answers", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = () => {
			throw new TypeError("Network request failed");
		};

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		const state = useSessionStore.getState();
		expect(state.hydrated).toBe(true);
		expect(state.serverUrl).toBe(SERVER_A);
		// No profile cookie was stored, so storage alone proves profileRequired; a failed probe must not downgrade it.
		expect(state.identity).toBe("profileRequired");
		expect(state.availability).toBe("unreachable");
		expect(state.expiry).toBe("valid");

		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().refresh();

		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().availability).toBe("reachable");
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");
	});
});

describe("launch with a saved server outside the app's contract", () => {
	test("validateActive refuses it with the connect reason instead of a generic unavailable", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({
			[`${SERVER_A}/v1/server`]: { version: "1.5.0", apiContractVersion: "1.5.0", minWebVersion: "1.5.0", status: "ok" },
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
		});

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		const state = useSessionStore.getState();
		expect(state.errorMessage).toBe(t().connectServerTooOld());
		expect(state.availability).toBe("unreachable");
		// The saved session is never derived against a server that cannot answer this build.
		expect(requests.some((request) => request.url === `${SERVER_A}/v1/me`)).toBe(false);
	});

	test("a server that dropped the app's contract asks to update the app", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({
			[`${SERVER_A}/v1/server`]: { version: "9.0.0", apiContractVersion: "9.0.0", minWebVersion: "9.0.0", status: "ok" },
		});

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		expect(useSessionStore.getState().errorMessage).toBe(t().connectAppTooOld());
	});
});

describe("launch with a stored cleartext public-HTTP server", () => {
	test("keeps the active server selected, marks it blocked, and sends no request", async () => {
		const publicServer = "http://media.example.com:3030";
		keychain.set(
			"servers.index",
			JSON.stringify({
				version: 1,
				activeId: publicServer,
				servers: [{ id: publicServer, serverUrl: publicServer, lastUsedAt: "2026-01-01T00:00:00.000Z" }],
			}),
		);
		keychain.set(
			serverJarKey(publicServer),
			JSON.stringify({ version: 1, cookieJar: { "better-auth.session_token": "tok-http", current_profile_id: "profile-a" } }),
		);

		await useSessionStore.getState().hydrate();

		const state = useSessionStore.getState();
		expect(state.serverUrl).toBe(publicServer);
		expect(state.status).toBe("serverUnreachable");
		expect(state.expiry).toBe("valid");
		expect(sessionController.listServers().map((server) => server.id)).toContain(publicServer);
		expect(sessionController.getCookieHeader()).toContain("better-auth.session_token=tok-http");
		expect(requests).toEqual([]);

		await useSessionStore.getState().login("ana@example.test", "secret");

		expect(useSessionStore.getState().errorMessage).toBe(t().connectHttpsRequired());
		expect(requests).toEqual([]);
	});
});

describe("launch with a rejected session", () => {
	test("a cold-start 401 marks the session expired, with the server reachable", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = () => Response.json({ code: "auth.session_invalid", message: "Session invalid" }, { status: 401 });

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		const state = useSessionStore.getState();
		expect(state.expiry).toBe("expired");
		expect(state.status).toBe("sessionExpired");
		expect(state.availability).toBe("reachable");
	});

	test("a cold-start 500 is a server error, not an expiry", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = () => Response.json({ code: "server.boom", message: "Boom" }, { status: 500 });

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		const state = useSessionStore.getState();
		expect(state.availability).toBe("serverError");
		expect(state.expiry).toBe("valid");
		expect(state.status).not.toBe("sessionExpired");
	});

	test("a cold-start 403 marks the account denied instead of leaving a stale main session", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = () => Response.json({ code: "forbidden", message: "Forbidden" }, { status: 403 });

		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();

		const state = useSessionStore.getState();
		expect(state.denied).toBe(true);
		expect(state.status).toBe("accessDenied");
		expect(state.availability).toBe("reachable");
		expect(state.expiry).toBe("valid");
		expect(state.user).toBeUndefined();
		expect(state.activeProfile).toBeUndefined();

		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().validateActive();

		const recovered = useSessionStore.getState();
		expect(recovered.denied).toBe(false);
		expect(recovered.status).toBe("ready");
		expect(recovered.activeProfile?.id).toBe("profile-a");
	});

	test("a 403 during refresh marks the account denied", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");

		respond = () => Response.json({ code: "permission.denied", message: "Denied" }, { status: 403 });
		await useSessionStore.getState().refresh();

		const state = useSessionStore.getState();
		expect(state.denied).toBe(true);
		expect(state.status).toBe("accessDenied");
		expect(state.activeProfile).toBeUndefined();
	});

	test("a failed refresh after a denial keeps the account denied instead of clearing it", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");

		respond = () => Response.json({ code: "permission.denied", message: "Denied" }, { status: 403 });
		await useSessionStore.getState().refresh();
		expect(useSessionStore.getState().denied).toBe(true);

		respond = () => {
			throw new TypeError("Network request failed");
		};
		await useSessionStore.getState().refresh();

		const state = useSessionStore.getState();
		expect(state.denied).toBe(true);
		expect(state.status).toBe("accessDenied");
		expect(state.availability).toBe("unreachable");
	});

	test("a failed retry while offline keeps the account denied until a request succeeds", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");

		respond = () => Response.json({ code: "forbidden", message: "Forbidden" }, { status: 403 });
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().denied).toBe(true);

		respond = () => {
			throw new TypeError("Network request failed");
		};
		await useSessionStore.getState().validateActive();
		let state = useSessionStore.getState();
		expect(state.denied).toBe(true);
		expect(state.status).toBe("accessDenied");
		expect(state.availability).toBe("unreachable");

		await useSessionStore.getState().refresh();
		state = useSessionStore.getState();
		expect(state.denied).toBe(true);
		expect(state.status).toBe("accessDenied");

		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().validateActive();
		state = useSessionStore.getState();
		expect(state.denied).toBe(false);
		expect(state.status).toBe("ready");
	});
});

describe("a session derive from the previous server", () => {
	const ME_A = `${SERVER_A}/v1/me`;
	const ME_B = `${SERVER_B}/v1/me`;

	async function readyOnServerA(): Promise<string> {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({
			[ME_A]: sessionFor("user-a", "profile-a", "Ana"),
			[ME_B]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");
		requests.length = 0;
		return idB;
	}

	function stallServerA(pending: ReturnType<typeof deferredResponse>): void {
		respond = (request) => (request.url === ME_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));
	}

	function expectServerB(): void {
		const state = useSessionStore.getState();
		expect(state.serverUrl).toBe(SERVER_B);
		expect(state.status).toBe("ready");
		expect(state.user?.id).toBe("user-b");
		expect(state.activeProfile?.id).toBe("profile-b");
	}

	test("a late validateActive success for the old server does not overwrite the new server identity", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		stallServerA(pending);

		const stale = useSessionStore.getState().validateActive();
		await waitForRequest(ME_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json(sessionFor("user-a", "profile-a", "Ana")));
		await stale;

		expectServerB();
	});

	test("a late validateActive failure for the old server does not mark the new server unreachable", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		stallServerA(pending);

		const stale = useSessionStore.getState().validateActive();
		await waitForRequest(ME_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.reject(new TypeError("Network request failed"));
		await stale;

		expectServerB();
	});

	test("a late refresh result for the old server does not overwrite the new server identity", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		stallServerA(pending);

		const stale = useSessionStore.getState().refresh();
		await waitForRequest(ME_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json(sessionFor("user-a", "profile-a", "Ana")));
		await stale;

		expectServerB();
	});

	test("a late login success for the old server does not sign in after a switch", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const LOGIN_A = `${SERVER_A}/v1/auth/login`;
		respond = (request) => (request.url === LOGIN_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const loggingIn = useSessionStore.getState().login("ana@example.test", "secret");
		await waitForRequest(LOGIN_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json({ token: "tok-late" }));
		await loggingIn;

		expectServerB();
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
		expect(requests.map((request) => request.url)).not.toContain(ME_A);
	});

	test("a late profile switch for the old server does not change the new server's profile", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const SWITCH_A = `${SERVER_A}/v1/me/sessions/current`;
		respond = (request) => (request.url === SWITCH_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const switching = useSessionStore.getState().selectProfile("profile-a");
		await waitForRequest(SWITCH_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json({ unlockToken: "unlock-late" }));
		expect(await switching).toBe(false);

		expectServerB();
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
	});

	test("a redeem whose adoption finishes after a switch does not report the new server as its result", async () => {
		const idB = await readyOnServerA();
		setSession({ identity: "anonymous", serverUrl: SERVER_A, user: undefined, activeProfile: undefined });
		const pending = deferredResponse();
		const REDEEM_A = `${SERVER_A}/v1/auth/quick-connect/redeem`;
		respond = (request) => {
			if (request.url === REDEEM_A) return Response.json({ token: "tok-voucher" });
			if (request.url === ME_A) return pending.promise;
			return Response.json(sessionFor("user-b", "profile-b", "Bo"));
		};

		const redeeming = useSessionStore.getState().redeemQuickConnect("ABCD-EFGH");
		await waitForRequest(ME_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json(sessionFor("user-a", "profile-a", "Ana")));

		expect(await redeeming).toBe(false);
		expectServerB();
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
	});

	test("a redeem whose adoption fails after a switch sets no error on the new server", async () => {
		const idB = await readyOnServerA();
		setSession({ identity: "anonymous", serverUrl: SERVER_A, user: undefined, activeProfile: undefined });
		const adoption = deferredVoid();
		const originalEnsure = sessionController.ensureSessionToken;
		let adoptionStarted = false;
		sessionController.ensureSessionToken = () => {
			adoptionStarted = true;
			return adoption.promise;
		};
		try {
			const REDEEM_A = `${SERVER_A}/v1/auth/quick-connect/redeem`;
			respond = (request) =>
				request.url === REDEEM_A ? Response.json({ token: "tok-voucher" }) : Response.json(sessionFor("user-b", "profile-b", "Bo"));

			const redeeming = useSessionStore.getState().redeemQuickConnect("ABCD-EFGH");
			await waitUntil(() => adoptionStarted, "session token adoption");
			await useSessionStore.getState().switchServer(idB);
			expectServerB();

			adoption.reject(new Error("Secure store locked"));

			expect(await redeeming).toBe(false);
			expectServerB();
			expect(useSessionStore.getState().errorMessage).toBeUndefined();
		} finally {
			sessionController.ensureSessionToken = originalEnsure;
		}
	});

	test("a late register success for the old server does not sign in after a switch", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const REGISTER_A = `${SERVER_A}/v1/auth/register`;
		respond = (request) => (request.url === REGISTER_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const registering = useSessionStore.getState().register("ana", "ana@example.test", "secret");
		await waitForRequest(REGISTER_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json({ token: "tok-late" }));
		await registering;

		expectServerB();
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
		expect(requests.map((request) => request.url)).not.toContain(ME_A);
	});

	test("a late register failure for the old server sets no error on the new server", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const REGISTER_A = `${SERVER_A}/v1/auth/register`;
		respond = (request) => (request.url === REGISTER_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const registering = useSessionStore.getState().register("ana", "ana@example.test", "secret");
		await waitForRequest(REGISTER_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();

		pending.resolve(Response.json({ code: "auth.register_failed", message: "Email already taken" }, { status: 400 }));
		await registering;

		expectServerB();
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
	});

	test("a late verifyTotp success for the old server does not sign in after a switch", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const VERIFY_A = `${SERVER_A}/v1/auth/two-factor/verify`;
		respond = (request) => (request.url === VERIFY_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const verifying = useSessionStore.getState().verifyTotp("123456");
		await waitForRequest(VERIFY_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();
		useSessionStore.setState({ totpRequired: true });

		pending.resolve(Response.json({ token: "tok-late-verified" }));
		await verifying;

		expectServerB();
		expect(useSessionStore.getState().totpRequired).toBe(true);
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
		expect(requests.map((request) => request.url)).not.toContain(ME_A);
	});

	test("a late verifyTotp rejection for the old server sets no error on the new server", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const VERIFY_A = `${SERVER_A}/v1/auth/two-factor/verify`;
		respond = (request) => (request.url === VERIFY_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const verifying = useSessionStore.getState().verifyTotp("123456");
		await waitForRequest(VERIFY_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();
		useSessionStore.setState({ totpRequired: true });

		pending.resolve(Response.json({ code: "auth.totp_invalid", message: "Invalid code" }, { status: 400 }));
		await verifying;

		expectServerB();
		expect(useSessionStore.getState().totpRequired).toBe(true);
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
	});

	test("a late verifyTotp without a token for the old server sets no error on the new server", async () => {
		const idB = await readyOnServerA();
		const pending = deferredResponse();
		const VERIFY_A = `${SERVER_A}/v1/auth/two-factor/verify`;
		respond = (request) => (request.url === VERIFY_A ? pending.promise : Response.json(sessionFor("user-b", "profile-b", "Bo")));

		const verifying = useSessionStore.getState().verifyTotp("123456");
		await waitForRequest(VERIFY_A);
		await useSessionStore.getState().switchServer(idB);
		expectServerB();
		useSessionStore.setState({ totpRequired: true });

		pending.resolve(Response.json({ token: null }));
		await verifying;

		expectServerB();
		expect(useSessionStore.getState().totpRequired).toBe(true);
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
	});
});

describe("a session revoked while an action is in flight", () => {
	const ME = `${SERVER_A}/v1/me`;
	const SWITCH = `${SERVER_A}/v1/me/sessions/current`;

	async function readyWithStalledSwitch(pending: ReturnType<typeof deferredResponse>): Promise<void> {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [ME]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");
		respond = (request) => {
			if (request.url === SWITCH) return pending.promise;
			if (request.url === ME) return Response.json({ code: "auth.session_invalid", message: "Session invalid" }, { status: 401 });
			return Response.json({ code: "not.found" }, { status: 404 });
		};
	}

	test("a late profile switch after a 401 revocation writes no cookie and does not restore the session", async () => {
		const pending = deferredResponse();
		await readyWithStalledSwitch(pending);

		const switching = useSessionStore.getState().selectProfile("profile-a");
		await waitForRequest(SWITCH);
		await reelvault.me.get().catch(() => undefined);
		expect(useSessionStore.getState().status).toBe("sessionExpired");

		pending.resolve(Response.json({ unlockToken: "unlock-late" }));
		expect(await switching).toBe(false);

		expect(useSessionStore.getState().status).toBe("sessionExpired");
		expect(sessionController.getCookieHeader()).toBeUndefined();
		expect(sessionController.currentProfileId).toBeUndefined();
	});

	test("a late profile switch after an anonymous revocation writes no cookie", async () => {
		const pending = deferredResponse();
		await readyWithStalledSwitch(pending);

		const switching = useSessionStore.getState().selectProfile("profile-a");
		await waitForRequest(SWITCH);
		useSessionStore.getState().revokeSession("anonymous");
		expect(useSessionStore.getState().status).toBe("anonymous");

		pending.resolve(Response.json({ unlockToken: "unlock-late" }));
		expect(await switching).toBe(false);

		expect(useSessionStore.getState().status).toBe("anonymous");
		expect(sessionController.getCookieHeader()).toBeUndefined();
		expect(sessionController.currentProfileId).toBeUndefined();
	});

	test("revoking an expired session recreates its identity client and a same-profile re-login reuses it", async () => {
		const ME = `${SERVER_A}/v1/me`;
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [ME]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");

		const identity = { serverId: useSessionStore.getState().serverId, profileId: "profile-a" };
		const probeKey = ["r43-001-probe"] as const;
		const beforeRevoke = currentQueryClient();
		queryClient.setQueryData(probeKey, "before");

		useSessionStore.getState().revokeSession("sessionExpired");
		expect(useSessionStore.getState().status).toBe("sessionExpired");

		// The expired state keeps the profile, so the registry must already point at that
		// identity's fresh client instead of the anonymous one.
		const afterRevoke = currentQueryClient();
		expect(afterRevoke).toBe(getQueryClientForIdentity(identity));
		expect(afterRevoke).not.toBe(beforeRevoke);
		expect(afterRevoke.getQueryData(probeKey)).toBeUndefined();

		respond = answering({
			[`${SERVER_A}/v1/auth/login`]: { token: "tok-new" },
			[ME]: sessionFor("user-a", "profile-a", "Ana"),
		});
		await useSessionStore.getState().login("ana@example.test", "secret");
		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");

		// Writes through the imperative proxy land in the same client the provider holds
		// after the expiry flip, not in a second registry-only client.
		expect(currentQueryClient()).toBe(afterRevoke);
		queryClient.setQueryData(probeKey, "after");
		expect(afterRevoke.getQueryData(probeKey)).toBe("after");
	});
});

describe("selectProfile when confirmation fails after the switch saved", () => {
	const ME = `${SERVER_A}/v1/me`;
	const SWITCH = `${SERVER_A}/v1/me/sessions/current`;

	async function readyOnProfileA(): Promise<void> {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [ME]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");
		requests.length = 0;
	}

	test("a lost connection while confirming the new profile resyncs the store instead of keeping the old profile", async () => {
		await readyOnProfileA();
		respond = (request) => {
			if (request.url === SWITCH) return Response.json({ unlockToken: "unlock-b" });
			throw new TypeError("Network request failed");
		};

		const switched = await useSessionStore.getState().selectProfile("profile-b");

		expect(switched).toBe(false);
		const state = useSessionStore.getState();
		expect(state.status).toBe("serverUnreachable");
		expect(state.user).toBeUndefined();
		expect(state.activeProfile).toBeUndefined();
		expect(state.errorMessage).toBe(t().errorNetwork());
		expect(sessionController.currentProfileId).toBe("profile-b");
	});

	test("confirming the new profile succeeds on the resync retry after a first failure", async () => {
		await readyOnProfileA();
		let meAttempts = 0;
		respond = (request) => {
			if (request.url === SWITCH) return Response.json({ unlockToken: "unlock-b" });
			meAttempts += 1;
			// The first derive (with the SDK's own retry) must fail as a whole, so throw twice.
			if (meAttempts <= 2) throw new TypeError("Network request failed");
			return Response.json(sessionFor("user-a", "profile-b", "Bo"));
		};

		const switched = await useSessionStore.getState().selectProfile("profile-b");

		expect(switched).toBe(true);
		const state = useSessionStore.getState();
		expect(state.status).toBe("ready");
		expect(state.activeProfile?.id).toBe("profile-b");
		expect(state.errorMessage).toBeUndefined();
		expect(sessionController.currentProfileId).toBe("profile-b");
	});

	test("a failed profile switch request keeps the old profile when nothing was saved", async () => {
		await readyOnProfileA();
		respond = (request) => {
			if (request.url === SWITCH) return Response.json({ code: "auth.pin_invalid", message: "Bad PIN" }, { status: 400 });
			return Response.json(sessionFor("user-a", "profile-a", "Ana"));
		};

		const switched = await useSessionStore.getState().selectProfile("profile-b", "0000");

		expect(switched).toBe(false);
		const state = useSessionStore.getState();
		expect(state.status).toBe("ready");
		expect(state.activeProfile?.id).toBe("profile-a");
		expect(sessionController.currentProfileId).toBeUndefined();
		expect(requests.map((request) => request.url)).not.toContain(ME);
	});
});

describe("connect to an address that does not answer", () => {
	test("refuses cleartext HTTP to a public host before probing", async () => {
		const connected = await useSessionStore.getState().connect("http://media.example.com:3030");

		expect(connected).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().connectHttpsRequired());
		expect(requests).toEqual([]);
	});

	test("gives up after one probe, reports the server unreachable, and a later connect succeeds", async () => {
		stalled = true;

		const first = await useSessionStore.getState().connect(SERVER_B);

		expect(first).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe("Nie udało się połączyć z serwerem. Sprawdź adres i sieć.");
		expect(requests.filter((request) => request.url === `${SERVER_B}/v1/setup`)).toHaveLength(1);

		stalled = false;
		respond = answering({ [`${SERVER_B}/v1/setup`]: { required: false } });

		const second = await useSessionStore.getState().connect(SERVER_B);

		expect(second).toBe(true);
		expect(useSessionStore.getState().status).toBe("anonymous");
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
	}, 20_000);

	test("a certificate rejection on connect explains the certificate instead of a generic unreachable error", async () => {
		respond = () => {
			throw new Error("self signed certificate in certificate chain");
		};

		const connected = await useSessionStore.getState().connect(SERVER_B);

		expect(connected).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().errorCertificate());
		expect(sessionController.listServers()).toEqual([]);
	});

	test("a server older than the app is refused with the reason and saved nowhere", async () => {
		respond = answering({
			[`${SERVER_B}/v1/setup`]: { required: false },
			[`${SERVER_B}/v1/server`]: { version: "1.5.0", apiContractVersion: "1.5.0", minWebVersion: "1.5.0", status: "ok" },
		});

		const connected = await useSessionStore.getState().connect(SERVER_B);

		expect(connected).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().connectServerTooOld());
		expect(sessionController.listServers()).toEqual([]);
	});

	test("a server that dropped the app's contract is refused asking to update the app", async () => {
		respond = answering({
			[`${SERVER_B}/v1/setup`]: { required: false },
			[`${SERVER_B}/v1/server`]: { version: "9.0.0", apiContractVersion: "9.0.0", minWebVersion: "9.0.0", status: "ok" },
		});

		const connected = await useSessionStore.getState().connect(SERVER_B);

		expect(connected).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().connectAppTooOld());
		expect(sessionController.listServers()).toEqual([]);
	});

	test("a server that answered but could not be saved reports a generic failure and keeps the previous server", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_B}/v1/setup`]: { required: false } });

		failSecureStoreWrites = true;
		const connected = await useSessionStore.getState().connect(SERVER_B);
		failSecureStoreWrites = false;

		expect(connected).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().errorGeneric());
		expect(sessionController.listServers().map((server) => server.id)).toEqual([idA]);
		expect(sessionController.serverUrl).toBe(SERVER_A);
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-a");
	});
});

describe("login with the server unreachable", () => {
	test("a login that cannot reach the server reports the connection problem in the app language", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", serverUrl: SERVER_A });
		respond = () => {
			throw new TypeError("Network request failed");
		};

		await useSessionStore.getState().login("ana@example.test", "secret");

		expect(useSessionStore.getState().errorMessage).toBe("Brak połączenia z serwerem. Sprawdź sieć i spróbuj ponownie.");
	});

	test("a login the server rejects with an unknown code shows the generic message, never the server's own text", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", serverUrl: SERVER_A });
		respond = () => Response.json({ code: "auth.something_new", message: "Something exploded" }, { status: 401 });

		await useSessionStore.getState().login("ana@example.test", "secret");

		expect(useSessionStore.getState().errorMessage).toBe("Coś poszło nie tak");
	});
});

describe("verifyTotp", () => {
	test("carries the two-factor challenge cookie from login to the verify request and clears it after success", async () => {
		const LOGIN = `${SERVER_A}/v1/auth/login`;
		const VERIFY = `${SERVER_A}/v1/auth/two-factor/verify`;
		const ME = `${SERVER_A}/v1/me`;
		respond = (request) => {
			if (request.url === LOGIN) {
				const headers = new Headers();
				headers.append("set-cookie", "better-auth.two_factor=challenge-sig; Path=/; HttpOnly; SameSite=Lax");
				return Response.json({ twoFactorRedirect: true, twoFactorMethods: ["totp"] }, { headers });
			}
			if (request.url === VERIFY) {
				const headers = new Headers();
				headers.append("set-cookie", "better-auth.session_token=tok-verified; Path=/; HttpOnly; SameSite=Lax");
				headers.append("set-cookie", "better-auth.two_factor=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
				return Response.json({ token: "tok-verified" }, { headers });
			}
			if (request.url === ME) return Response.json(sessionFor("user-a", "profile-a", "Ana"));
			return Response.json({ code: "not.found" }, { status: 404 });
		};
		await sessionController.addServer(SERVER_A);
		setSession({ identity: "anonymous", serverUrl: SERVER_A });

		await useSessionStore.getState().login("ana@example.test", "secret");

		expect(useSessionStore.getState().totpRequired).toBe(true);
		expect(sessionController.getCookieHeader()).toBe("better-auth.two_factor=challenge-sig");
		expect(requests.find((request) => request.url === LOGIN)?.cookie).toBeNull();

		await useSessionStore.getState().verifyTotp("123456");

		expect(requests.find((request) => request.url === VERIFY)?.cookie).toBe("better-auth.two_factor=challenge-sig");
		const state = useSessionStore.getState();
		expect(state.status).toBe("ready");
		expect(state.totpRequired).toBe(false);
		expect(state.activeProfile?.id).toBe("profile-a");
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-verified");
	});

	test("signs in when the code is accepted and the session confirms the profile", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", totpRequired: true });
		respond = answering({
			[`${SERVER_A}/v1/auth/two-factor/verify`]: { token: "tok-verified" },
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
		});

		await useSessionStore.getState().verifyTotp("123456");

		const state = useSessionStore.getState();
		expect(state.status).toBe("ready");
		expect(state.activeProfile?.id).toBe("profile-a");
		expect(state.totpRequired).toBe(false);
		expect(state.errorMessage).toBeUndefined();
	});

	test("reports an unconfirmed session instead of falling through to profile selection", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", totpRequired: true });
		respond = (request) =>
			request.url === `${SERVER_A}/v1/me`
				? Response.json({ code: "auth.session_invalid", message: "Session invalid" }, { status: 401 })
				: Response.json({ token: "tok-verified" });

		await useSessionStore.getState().verifyTotp("123456");

		const state = useSessionStore.getState();
		expect(state.status).toBe("anonymous");
		expect(state.totpRequired).toBe(true);
		expect(state.errorMessage).toBe("Nie udało się potwierdzić sesji");
	});

	test("routes to profile selection when the server says a profile is required", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", totpRequired: true });
		respond = (request) =>
			request.url === `${SERVER_A}/v1/me`
				? Response.json({ code: "auth.profile_required", message: "Choose a profile" }, { status: 401 })
				: Response.json({ token: "tok-verified" });

		await useSessionStore.getState().verifyTotp("123456");

		expect(useSessionStore.getState().status).toBe("profileRequired");
		expect(useSessionStore.getState().errorMessage).toBeUndefined();
	});
});

describe("quick connect code fallback", () => {
	const REDEEM = `${SERVER_A}/v1/auth/quick-connect/redeem`;
	const AUTHORIZE = `${SERVER_A}/v1/auth/quick-connect/authorize`;

	function routes(table: Record<string, () => Response>): (request: RecordedRequest) => Response {
		return (request) => {
			const handler = table[request.url];
			return handler === undefined ? Response.json({ code: "not.found" }, { status: 404 }) : handler();
		};
	}

	function rejected(code: string, status = 400): Response {
		return Response.json({ code, message: code }, { status });
	}

	test("a typed code that redeem rejects as a pairing code asks for sign-in and never authorizes while signed out", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", serverUrl: SERVER_A });
		respond = routes({ [REDEEM]: () => rejected("quick_connect.code_requires_authorize") });

		const redeemed = await useSessionStore.getState().redeemQuickConnect("ABCD-EFGH");

		expect(redeemed).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().quickConnectNeedsSignIn());
		expect(requests.map((request) => request.url)).not.toContain(AUTHORIZE);
	});

	test("a pairing code sent to redeem while signed in is refused and never authorized", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = routes({ [REDEEM]: () => rejected("quick_connect.code_requires_authorize") });

		const redeemed = await useSessionStore.getState().redeemQuickConnect("ABCD-EFGH");

		expect(redeemed).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().quickConnectCodeRequiresAuthorize());
		expect(requests.map((request) => request.url)).not.toContain(AUTHORIZE);
	});

	test("approving a pairing code the server no longer accepts reports a failed approval", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = routes({ [AUTHORIZE]: () => Response.json({ success: false }) });

		const approval = await useSessionStore.getState().approveQuickConnect("ABCD-EFGH");

		expect(approval).toEqual({ status: "failed" });
	});

	test("a typed code that authorize rejects as a login code is refused while signed in and never redeems", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = routes({ [AUTHORIZE]: () => rejected("quick_connect.code_requires_redeem") });

		const approval = await useSessionStore.getState().approveQuickConnect("ABCD-EFGH");

		expect(approval).toEqual({ status: "notice", text: t().quickConnectAlreadySignedIn() });
		expect(requests.map((request) => request.url)).not.toContain(REDEEM);
		expect(useSessionStore.getState().status).toBe("ready");
	});

	test("a typed code that authorize rejects as a login code is redeemed while signed out", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", serverUrl: SERVER_A });
		respond = routes({
			[AUTHORIZE]: () => rejected("quick_connect.code_requires_redeem"),
			[REDEEM]: () => Response.json({ token: "tok-voucher" }),
			[`${SERVER_A}/v1/me`]: () => Response.json(sessionFor("user-a", "profile-a", "Ana")),
		});

		const approval = await useSessionStore.getState().approveQuickConnect("ABCD-EFGH");

		expect(approval).toEqual({ status: "signed-in" });
		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");
	});

	test("other redeem failures show the generic message and never authorize", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", serverUrl: SERVER_A });
		respond = routes({ [REDEEM]: () => Response.json({ code: "quick_connect.code_expired", message: "Code expired" }, { status: 400 }) });

		const redeemed = await useSessionStore.getState().redeemQuickConnect("ABCD-EFGH");

		expect(redeemed).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe(t().errorGeneric());
		expect(requests.map((request) => request.url)).not.toContain(AUTHORIZE);
	});

	test("approving a code the server reports as expired or unknown explains it instead of a generic failure", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = routes({ [AUTHORIZE]: () => rejected("quick_connect.code_invalid", 404) });

		const approval = await useSessionStore.getState().approveQuickConnect("ABCD-EFGH");

		expect(approval).toEqual({
			status: "notice",
			text: "Ten kod jest nieprawidłowy albo wygasł. Wygeneruj nowy kod i spróbuj ponownie.",
		});
	});

	test("approving a code the server reports as already used says so", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = routes({ [AUTHORIZE]: () => rejected("quick_connect.code_already_used") });

		const approval = await useSessionStore.getState().approveQuickConnect("ABCD-EFGH");

		expect(approval).toEqual({ status: "notice", text: "Ten kod został już użyty. Wygeneruj nowy kod, aby kontynuować." });
	});

	test("a login code the server no longer accepts says it is invalid or expired", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "anonymous", serverUrl: SERVER_A });
		respond = routes({ [REDEEM]: () => rejected("quick_connect.voucher_invalid", 404) });

		const redeemed = await useSessionStore.getState().redeemQuickConnect("ABCD-EFGH");

		expect(redeemed).toBe(false);
		expect(useSessionStore.getState().errorMessage).toBe("Ten kod jest nieprawidłowy albo wygasł. Wygeneruj nowy kod i spróbuj ponownie.");
	});

	test("a pairing link pasted into the login-code field on a signed-in phone names the Profile approval", () => {
		const payload = parseQuickConnectPayload(`${SERVER_A}/quick-connect?code=ABCD-EFGH`, "redeem");
		const decision = decideQuickConnectScan({ payload, signedIn: true, currentServer: SERVER_A });

		expect(quickConnectNotice(decision)).toBe("Ten kod zatwierdzisz w Profilu, w sekcji „Szybkie łączenie”.");
	});
});

describe("push registration release", () => {
	let released: Array<{ serverId: string; requestsBefore: number; final: boolean }> = [];
	let restored = 0;
	let detachRegistrar: (() => void) | undefined;
	// When set, the next release waits on this gate instead of resolving at once.
	let stalledRelease: ReturnType<typeof deferredVoid> | undefined;

	beforeEach(() => {
		released = [];
		restored = 0;
		stalledRelease = undefined;
		registerDeviceNotificationBridge({ releasePushRegistration, restorePushRegistration });
		detachRegistrar = attachPushRegistrar({
			sync: () => Promise.resolve(),
			refresh: () => Promise.resolve(),
			retry: () => Promise.resolve(),
			release: (serverId, final) => {
				released.push({ serverId, requestsBefore: requests.length, final: final ?? false });
				const gate = stalledRelease;
				stalledRelease = undefined;
				return gate === undefined ? Promise.resolve() : gate.promise;
			},
			restore: () => {
				restored += 1;
				return Promise.resolve();
			},
		});
	});

	afterEach(() => {
		detachRegistrar?.();
	});

	test("logout releases the active server before the logout request is sent", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });

		await useSessionStore.getState().logout();

		const logoutIndex = requests.findIndex((request) => request.url === `${SERVER_A}/v1/auth/logout`);
		expect(logoutIndex).toBeGreaterThanOrEqual(0);
		expect(released.map((entry) => entry.serverId)).toEqual([SERVER_A]);
		expect(released[0]?.requestsBefore).toBeLessThanOrEqual(logoutIndex);
	});

	test("removing the active server releases it, and removing another server does not", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().switchServer(idA);
		released = [];

		await useSessionStore.getState().removeServer(idB);
		expect(released).toEqual([]);

		await useSessionStore.getState().removeServer(idA);
		expect(released.map((entry) => entry.serverId)).toEqual([idA]);
	});

	test("switching servers releases the server that is being left", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
			[`${SERVER_B}/v1/me`]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		released = [];

		await useSessionStore.getState().switchServer(idB);

		expect(released.map((entry) => entry.serverId)).toEqual([idA]);
		expect(useSessionStore.getState().serverUrl).toBe(SERVER_B);
	});

	test("an unauthorized response ends the session and releases the active server's device", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");
		released = [];
		respond = () => Response.json({ code: "auth.session_invalid", message: "Session invalid" }, { status: 401 });

		await reelvault.me.get().catch(() => undefined);

		expect(useSessionStore.getState().status).toBe("sessionExpired");
		expect(useSessionStore.getState().expiry).toBe("expired");
		expect(sessionController.getCookieHeader()).toBeUndefined();
		expect(released.map((entry) => entry.serverId)).toEqual([idA]);
	});

	test("a late 401 from a server the app already left does not end the current session", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		released = [];
		respond = () => {
			const response = Response.json({ code: "auth.session_invalid", message: "Session invalid" }, { status: 401 });
			Object.defineProperty(response, "url", { value: `${SERVER_B}/v1/me` });
			return response;
		};

		await reelvault.me.get().catch(() => undefined);

		expect(useSessionStore.getState().status).toBe("ready");
		expect(sessionController.getCookieHeader()).toBeDefined();
		expect(released).toEqual([]);
	});

	test("connecting to another server releases the server being left", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = answering({ [`${SERVER_B}/v1/setup`]: { required: false } });

		const connected = await useSessionStore.getState().connect(SERVER_B);

		expect(connected).toBe(true);
		expect(released.map((entry) => entry.serverId)).toEqual([idA]);
	});

	test("a logout stalled on the push release does not log out the server switched to meanwhile", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
			[`${SERVER_B}/v1/me`]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-a");
		released = [];
		requests.length = 0;

		const gate = deferredVoid();
		stalledRelease = gate;
		const loggingOut = useSessionStore.getState().logout();
		await waitUntil(() => released.length > 0, "push release for logout");
		await useSessionStore.getState().switchServer(idB);
		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().activeProfile?.id).toBe("profile-b");

		gate.resolve();
		await loggingOut;

		expect(requests.map((request) => request.url)).not.toContain(`${SERVER_B}/v1/auth/logout`);
		expect(requests.map((request) => request.url)).not.toContain(`${SERVER_A}/v1/auth/logout`);
		expect(sessionController.serverUrl).toBe(SERVER_B);
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-b");
		const state = useSessionStore.getState();
		expect(state.status).toBe("ready");
		expect(state.activeProfile?.id).toBe("profile-b");
	});

	test("a switch stalled on the push release does not switch after a logout meanwhile", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
			[`${SERVER_B}/v1/me`]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		released = [];
		requests.length = 0;

		const gate = deferredVoid();
		stalledRelease = gate;
		const switching = useSessionStore.getState().switchServer(idB);
		await waitUntil(() => released.length > 0, "push release for switch");
		await useSessionStore.getState().logout();

		gate.resolve();
		await switching;

		expect(sessionController.serverUrl).toBe(SERVER_A);
		expect(sessionController.getCookieHeader()).toBeUndefined();
		expect(requests.map((request) => request.url)).not.toContain(`${SERVER_B}/v1/me`);
		expect(useSessionStore.getState().status).toBe("anonymous");
	});

	test("a connect stalled on the push release does not add the server after a logout meanwhile", async () => {
		await signIn(SERVER_A, "tok-a");
		setSession({ identity: "ready", serverUrl: SERVER_A });
		respond = answering({ [`${SERVER_B}/v1/setup`]: { required: false } });
		released = [];

		const gate = deferredVoid();
		stalledRelease = gate;
		const connecting = useSessionStore.getState().connect(SERVER_B);
		await waitUntil(() => released.length > 0, "push release for connect");
		await useSessionStore.getState().logout();

		gate.resolve();

		expect(await connecting).toBe(false);
		expect(sessionController.listServers().map((server) => server.serverUrl)).toEqual([SERVER_A]);
		expect(sessionController.serverUrl).toBe(SERVER_A);
	});

	test("removing the active server stalled on the push release does not remove it after a logout meanwhile", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		await signIn(SERVER_B, "tok-b");
		respond = answering({
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
			[`${SERVER_B}/v1/me`]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		released = [];

		const gate = deferredVoid();
		stalledRelease = gate;
		const removing = useSessionStore.getState().removeServer(idA);
		await waitUntil(() => released.length > 0, "push release for remove");
		await useSessionStore.getState().logout();

		gate.resolve();
		await removing;

		expect(
			sessionController
				.listServers()
				.map((server) => server.serverUrl)
				.toSorted(),
		).toEqual([SERVER_A, SERVER_B]);
		expect(sessionController.serverUrl).toBe(SERVER_A);
		expect(sessionController.getCookieHeader()).toBeUndefined();
	});

	test("a switch whose save fails restores the released push registration and stays on the old server", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({
			[`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana"),
			[`${SERVER_B}/v1/me`]: sessionFor("user-b", "profile-b", "Bo"),
		});
		await useSessionStore.getState().switchServer(idA);
		released = [];
		restored = 0;

		failSecureStoreWrites = true;
		await expect(useSessionStore.getState().switchServer(idB)).rejects.toThrow("secure store locked");
		failSecureStoreWrites = false;

		expect(released.map((entry) => entry.serverId)).toEqual([idA]);
		expect(restored).toBe(1);
		expect(sessionController.activeServer()?.id).toBe(idA);
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-a");
		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().serverUrl).toBe(SERVER_A);
	});

	test("a logout whose save fails restores the released push registration and keeps the session cookies", async () => {
		await signIn(SERVER_A, "tok-a");
		useSessionStore.setState({ status: "ready", serverUrl: SERVER_A });
		released = [];
		restored = 0;

		failSecureStoreWrites = true;
		await expect(useSessionStore.getState().logout()).rejects.toThrow("secure store locked");
		failSecureStoreWrites = false;

		expect(released.map((entry) => entry.serverId)).toEqual([SERVER_A]);
		expect(restored).toBe(1);
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-a");
		expect(useSessionStore.getState().status).toBe("ready");
	});

	test("a logout whose server call succeeded does not restore push registration when the save fails", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		useSessionStore.setState({ status: "ready", serverUrl: SERVER_A });

		// Swap the counting fake for the real registrar on fake ports: a restore would issue a
		// real registerDevice request with the cookies the server already ended.
		detachRegistrar?.();
		const registerRequests: unknown[] = [];
		let savedRegistration: { serverId: string; profileId: string | undefined; token: string; deviceId: string } | undefined;
		const registrar = createPushRegistrar({
			platform: "android",
			appVersion: undefined,
			activeServerId: () => sessionController.activeServer()?.id,
			activeProfileId: () => "profile-a",
			loadRegistration: () => Promise.resolve(savedRegistration),
			saveRegistration: (registration) => {
				savedRegistration = registration;
				return Promise.resolve();
			},
			clearRegistration: () => {
				savedRegistration = undefined;
				return Promise.resolve();
			},
			loadPendingRemovals: () => Promise.resolve([]),
			savePendingRemovals: () => Promise.resolve(),
			requestPermission: () => Promise.resolve(true),
			fetchToken: () => Promise.resolve({ kind: "token", token: "device-token" }),
			registerDevice: (request) => {
				registerRequests.push(request);
				return Promise.reject(
					new ReelVaultError(401, "Unauthorized", { code: "auth.session_invalid" }, `${SERVER_A}/v1/notifications/devices`),
				);
			},
			unregisterDevice: () => Promise.resolve(undefined),
			subscribeToTokenChanges: () => () => undefined,
		});
		detachRegistrar = attachPushRegistrar(registrar);
		await registrar.sync({ serverId: idA, profileId: "profile-a", wanted: true });
		registerRequests.length = 0;

		respond = answering({ [`${SERVER_A}/v1/auth/logout`]: { success: true } });
		failSecureStoreWrites = true;
		await expect(useSessionStore.getState().logout()).rejects.toThrow("secure store locked");
		failSecureStoreWrites = false;

		// No restore request went out with the dead session, and the store did not revoke itself.
		expect(registerRequests).toEqual([]);
		expect(sessionController.getCookieHeader()).toBe("better-auth.session_token=tok-a");
		expect(useSessionStore.getState().status).toBe("ready");
	});

	test("a switch whose target vanished while its push release was pending restores the released registration", async () => {
		const idA = await signIn(SERVER_A, "tok-a");
		const idB = await signIn(SERVER_B, "tok-b");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().switchServer(idA);
		released = [];
		restored = 0;

		const gate = deferredVoid();
		stalledRelease = gate;
		const switching = useSessionStore.getState().switchServer(idB);
		await waitUntil(() => released.length > 0, "push release for switch");
		await sessionController.removeServer(idB);

		gate.resolve();
		await switching;

		expect(restored).toBe(1);
		expect(sessionController.activeServer()?.id).toBe(idA);
		expect(useSessionStore.getState().status).toBe("ready");
		expect(useSessionStore.getState().errorMessage).toBe(t().serverSwitchFailed());
	});

	test("a revoked session keeps the jar cleared even when the save fails", async () => {
		await signIn(SERVER_A, "tok-a");
		respond = answering({ [`${SERVER_A}/v1/me`]: sessionFor("user-a", "profile-a", "Ana") });
		await useSessionStore.getState().hydrate();
		await useSessionStore.getState().validateActive();
		expect(useSessionStore.getState().status).toBe("ready");
		released = [];
		respond = () => Response.json({ code: "auth.session_invalid", message: "Session invalid" }, { status: 401 });

		failSecureStoreWrites = true;
		await reelvault.me.get().catch(() => undefined);
		failSecureStoreWrites = false;

		expect(useSessionStore.getState().status).toBe("sessionExpired");
		expect(sessionController.getCookieHeader()).toBeUndefined();
		expect(released.map((entry) => entry.serverId)).toEqual([SERVER_A]);
		// The revocation release is final: no later failed save may restore this target.
		expect(released.map((entry) => entry.final)).toEqual([true]);
	});
});

describe("quick connect start errors", () => {
	const INITIATE_URL = `${SERVER_A}/v1/auth/quick-connect/initiate`;

	test("a lost connection or a timeout reads as a connection problem", () => {
		expect(quickConnectStartErrorMessage(new NetworkError("Network request failed", INITIATE_URL))).toBe(t().errorNetwork());
		expect(quickConnectStartErrorMessage(new TimeoutError(INITIATE_URL, 10_000))).toBe(t().errorNetwork());
	});

	test("a rate limit and a failed code generation have their own messages", () => {
		expect(quickConnectStartErrorMessage(new ReelVaultError(429, "Too Many Requests", {}, INITIATE_URL))).toBe(
			t().quickConnectRateLimited(),
		);
		expect(
			quickConnectStartErrorMessage(
				new ReelVaultError(
					500,
					"Internal Server Error",
					{ code: "quick_connect.code_generation_failed", message: "No code" },
					INITIATE_URL,
				),
			),
		).toBe(t().quickConnectStartFailed());
	});

	test("any other failure shows the generic message and never the server's own text", () => {
		const serverText = new ReelVaultError(
			500,
			"Internal Server Error",
			{ code: "server.boom", message: "Database exploded" },
			INITIATE_URL,
		);
		expect(quickConnectStartErrorMessage(serverText)).toBe(t().errorGeneric());
		expect(quickConnectStartErrorMessage(new Error("Database exploded"))).toBe(t().errorGeneric());
		expect(quickConnectStartErrorMessage("not an error")).toBe(t().errorGeneric());
	});
});
