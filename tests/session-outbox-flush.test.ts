import { afterAll, describe, expect, mock, test } from "bun:test";

interface RecordedRequest {
	method: string;
	url: string;
	cookie: string | null;
}

const requests: RecordedRequest[] = [];
const keychain = new Map<string, string>();
const kvEntries = new Map<string, string>();

function urlOf(input: RequestInfo | URL): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	return input.url;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
	(input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		requests.push({
			method: init?.method ?? "GET",
			url: urlOf(input),
			cookie: new Headers(init?.headers).get("cookie"),
		});
		return Promise.resolve(Response.json({}));
	},
	{ preconnect: () => undefined },
);

await mock.module("expo-secure-store", () => ({
	WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
	getItemAsync: (key: string) => Promise.resolve(keychain.get(key) ?? null),
	setItemAsync: (key: string, value: string) => {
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
	getLocales: () => [{ languageCode: "en" }],
}));

const { playbackProgressOperationKey } = await import("@/common/api/mutation-outbox");
const { enqueueOperation, flushMutationOutbox } = await import("@/common/api/outbox-runtime");
const { sessionController } = await import("@/common/api/runtime");
const { useSessionStore } = await import("@/common/features/session/session-store");
const { subscribeOutboxFlushOnSessionReady } = await import("@/common/features/session/session-outbox-flush");

const SERVER = "http://192.168.1.10:3030";

afterAll(() => {
	globalThis.fetch = originalFetch;
});

async function waitForRequest(url: string): Promise<void> {
	for (let attempt = 0; attempt < 200; attempt += 1) {
		if (requests.some((request) => request.url === url)) return;
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});
	}
	throw new Error(`request never issued: ${url}`);
}

function tick(): Promise<void> {
	return new Promise<void>((resolve) => {
		setTimeout(resolve, 0);
	});
}

async function waitUntil(condition: () => boolean, what: string): Promise<void> {
	for (let attempt = 0; attempt < 200; attempt += 1) {
		if (condition()) return;
		await tick();
	}
	throw new Error(`condition never met: ${what}`);
}

describe("outbox flush when the session becomes ready", () => {
	test("one flush per ready transition, and a later re-authentication under the same owner flushes again", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok-a; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-a; Path=/");
		await enqueueOperation({
			key: playbackProgressOperationKey("file-1"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-1", position: 120 },
		});
		const serverUrl = sessionController.serverUrl;
		if (serverUrl === undefined) throw new Error("server was not added");

		const unsubscribe = subscribeOutboxFlushOnSessionReady();
		useSessionStore.setState({ status: "sessionExpired", expiry: "expired" });
		useSessionStore.setState({ status: "ready", expiry: "valid", identity: "ready", availability: "reachable" });

		await waitForRequest(`${serverUrl}/v1/me/playback-progress/file-1`);
		expect(requests).toHaveLength(1);
		expect(requests[0]?.method).toBe("PUT");
		expect(requests[0]?.cookie).toContain("current_profile_id=profile-a");
		await flushMutationOutbox();

		await enqueueOperation({
			key: playbackProgressOperationKey("file-2"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-2", position: 60 },
		});
		useSessionStore.setState({ status: "ready", errorMessage: undefined });
		await tick();
		await tick();
		expect(requests.some((request) => request.url.endsWith("/playback-progress/file-2"))).toBe(false);
		expect(requests).toHaveLength(1);

		useSessionStore.setState({ status: "sessionExpired", expiry: "expired" });
		useSessionStore.setState({ status: "ready", expiry: "valid", identity: "ready", availability: "reachable" });

		await waitForRequest(`${serverUrl}/v1/me/playback-progress/file-2`);
		expect(requests).toHaveLength(2);

		unsubscribe();
	});

	test("a change queued after a realtime revocation keeps the profile it was made under", async () => {
		requests.length = 0;
		for (const server of sessionController.listServers()) await sessionController.removeServer(server.id);
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok-a; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-a; Path=/");
		const serverUrl = sessionController.serverUrl;
		if (serverUrl === undefined) throw new Error("server was not added");
		useSessionStore.setState({ status: "ready", identity: "ready", expiry: "valid", availability: "reachable" });

		useSessionStore.getState().revokeSession("anonymous");
		await waitUntil(() => sessionController.currentProfileId === undefined, "the revoked jar clears its profile");
		expect(useSessionStore.getState().status).toBe("anonymous");

		const queued = await enqueueOperation({
			key: playbackProgressOperationKey("file-revoked"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-revoked", position: 45 },
		});
		expect(queued.owner).toBe(`${serverUrl}#profile-a`);
		await flushMutationOutbox();
	});

	test("signing out drops the outbox profile so later writes do not belong to the old profile", async () => {
		requests.length = 0;
		for (const server of sessionController.listServers()) await sessionController.removeServer(server.id);
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok-a; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-a; Path=/");
		const serverUrl = sessionController.serverUrl;
		if (serverUrl === undefined) throw new Error("server was not added");
		useSessionStore.setState({ status: "ready", identity: "ready", expiry: "valid", availability: "reachable" });

		await useSessionStore.getState().logout();

		expect(sessionController.currentProfileId).toBeUndefined();
		expect(sessionController.outboxProfileId).toBeUndefined();
		const queued = await enqueueOperation({
			key: playbackProgressOperationKey("file-signed-out"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-signed-out", position: 10 },
		});
		expect(queued.owner).toBe(`${serverUrl}#`);
		await flushMutationOutbox();
	});

	test("a change queued after the expired jar lost its profile replays after the same profile signs back in", async () => {
		requests.length = 0;
		for (const server of sessionController.listServers()) await sessionController.removeServer(server.id);
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok-a; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-a; Path=/");
		const serverUrl = sessionController.serverUrl;
		if (serverUrl === undefined) throw new Error("server was not added");
		useSessionStore.setState({ status: "ready", identity: "ready", expiry: "valid", availability: "reachable" });

		useSessionStore.getState().revokeSession("sessionExpired");
		await waitUntil(() => sessionController.currentProfileId === undefined, "the revoked jar clears its profile");

		const queued = await enqueueOperation({
			key: playbackProgressOperationKey("file-expired"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-expired", position: 30 },
		});
		expect(queued.owner).toBe(`${serverUrl}#profile-a`);

		const unsubscribe = subscribeOutboxFlushOnSessionReady();
		await sessionController.applySetCookie("better-auth.session_token=tok-b; Path=/");
		await sessionController.setProfile("profile-a");
		useSessionStore.setState({ status: "ready", identity: "ready", expiry: "valid", availability: "reachable" });

		await waitForRequest(`${serverUrl}/v1/me/playback-progress/file-expired`);
		expect(requests).toHaveLength(1);
		expect(requests[0]?.cookie).toContain("better-auth.session_token=tok-b");
		expect(requests[0]?.cookie).toContain("current_profile_id=profile-a");

		unsubscribe();
	});
});
