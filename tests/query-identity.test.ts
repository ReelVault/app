import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { identityKey, type QueryIdentity } from "@/common/api/identity";
import {
	activateQueryIdentity,
	currentQueryClient,
	dropQueryIdentity,
	dropQueryServer,
	getQueryClientForIdentity,
	queryClientRegistry,
} from "@/common/api/queries/query-client";
import { createQueryKeys, queryKeys, setQueryIdentityProvider } from "@/common/api/queries/query-keys";
import { queryKeysForRealtimeEvent } from "@/common/features/realtime/realtime-invalidations";

const SERVER_A = "http://192.168.1.10:3030";
const SERVER_B = "http://192.168.1.11:3030";
const IDENTITY_A: QueryIdentity = { serverId: SERVER_A, profileId: "profile-a" };
const IDENTITY_B: QueryIdentity = { serverId: SERVER_B, profileId: "profile-b" };
const IDENTITY_A2: QueryIdentity = { serverId: SERVER_A, profileId: "profile-a2" };

let providerIdentity: QueryIdentity = { serverId: "", profileId: "" };

const keychain = new Map<string, string>();
interface RecordedRequest {
	url: string;
	cookie: string | null;
}
const requests: RecordedRequest[] = [];

function urlOf(input: RequestInfo | URL): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	return input.url;
}

const originalFetch = globalThis.fetch;
const fetchMock = Object.assign(
	(input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const url = urlOf(input);
		requests.push({ url, cookie: new Headers(init?.headers).get("cookie") });
		const user = url.startsWith(SERVER_A) ? "user-a" : "user-b";
		const profile = url.startsWith(SERVER_A) ? "profile-a" : "profile-b";
		return Promise.resolve(Response.json({ user: { id: user }, profile: { id: profile } }));
	},
	{ preconnect: () => undefined },
);
globalThis.fetch = fetchMock;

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

const { clientForServerId, dropServerClient, reelvault, sessionController } = await import("@/common/api/runtime");

beforeEach(async () => {
	// Other files in a combined run install their own fetch mock; reinstall
	// ours and drop cached SDK clients so their fetchers rebind to it.
	globalThis.fetch = fetchMock;
	dropServerClient(SERVER_A);
	dropServerClient(SERVER_B);
	queryClientRegistry.clear();
	providerIdentity = { serverId: "", profileId: "" };
	setQueryIdentityProvider(() => providerIdentity);
	for (const server of sessionController.listServers()) {
		await sessionController.removeServer(server.id);
		dropServerClient(server.id);
	}
	requests.length = 0;
});

afterEach(() => {
	queryClientRegistry.clear();
	setQueryIdentityProvider(undefined);
});

async function signIn(serverUrl: string, token: string, profileId: string): Promise<string> {
	const id = await sessionController.addServer(serverUrl);
	if (id === undefined) throw new Error("addServer rejected the URL");
	await sessionController.applySetCookie(`better-auth.session_token=${token}; Path=/`);
	await sessionController.applySetCookie(`current_profile_id=${profileId}; Path=/`);
	return id;
}

describe("identity-scoped query keys", () => {
	test("two identities never share a factory entry", () => {
		const keysA = createQueryKeys(IDENTITY_A);
		const keysB = createQueryKeys(IDENTITY_B);
		const keysA2 = createQueryKeys(IDENTITY_A2);

		expect(keysA.details("meta-1")).toEqual(["identity", SERVER_A, "profile-a", "details", "meta-1"]);
		expect(keysA.me).not.toEqual(keysB.me);
		expect(keysA.me).not.toEqual(keysA2.me);
		expect(keysB.continueWatching).not.toEqual(keysA2.continueWatching);
	});

	test("the live factory follows the identity active when the key is read", () => {
		providerIdentity = IDENTITY_A;
		const keyA = queryKeys.details("meta-1");
		providerIdentity = IDENTITY_B;

		expect(queryKeys.details("meta-1")).not.toEqual(keyA);
		expect(queryKeys.details("meta-1")).toEqual(createQueryKeys(IDENTITY_B).details("meta-1"));
	});

	test("two identities never share a cache entry in the registry", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(createQueryKeys(IDENTITY_A).details("meta-1"), { id: "from-a" });
		const clientB = activateQueryIdentity(IDENTITY_B);

		expect(clientB.getQueryData(createQueryKeys(IDENTITY_B).details("meta-1"))).toBeUndefined();
		expect(clientB.getQueryData(createQueryKeys(IDENTITY_A).details("meta-1"))).toBeUndefined();
		expect(getQueryClientForIdentity(IDENTITY_A).getQueryData(createQueryKeys(IDENTITY_A).details("meta-1"))).toEqual({ id: "from-a" });
	});
});

describe("per-identity QueryClient LRU", () => {
	test("switching back hits the kept client and its cache", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(createQueryKeys(IDENTITY_A).libraries, { data: ["a"] });
		activateQueryIdentity(IDENTITY_B);
		currentQueryClient().setQueryData(createQueryKeys(IDENTITY_B).libraries, { data: ["b"] });

		const switchedBack = activateQueryIdentity(IDENTITY_A);

		expect(switchedBack).toBe(clientA);
		expect(switchedBack.getQueryData(createQueryKeys(IDENTITY_A).libraries)).toEqual({ data: ["a"] });
	});

	test("the LRU keeps at most three identities and evicts the least recent", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		const clientB = activateQueryIdentity(IDENTITY_B);
		activateQueryIdentity(IDENTITY_A2);
		// Touching A makes B the least recent, so the fourth identity evicts B.
		expect(activateQueryIdentity(IDENTITY_A)).toBe(clientA);
		activateQueryIdentity({ serverId: SERVER_B, profileId: "profile-b2" });

		// Evicted B comes back as a fresh, empty client; A kept its instance.
		const recreatedB = getQueryClientForIdentity(IDENTITY_B);
		expect(recreatedB).not.toBe(clientB);
		expect(recreatedB.getQueryData(createQueryKeys(IDENTITY_B).libraries)).toBeUndefined();
		expect(activateQueryIdentity(IDENTITY_A)).toBe(clientA);
	});

	test("dropping one identity leaves the others intact", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(createQueryKeys(IDENTITY_A).libraries, { data: ["a"] });
		const clientB = activateQueryIdentity(IDENTITY_B);
		clientB.setQueryData(createQueryKeys(IDENTITY_B).libraries, { data: ["b"] });

		dropQueryIdentity(IDENTITY_A);

		expect(currentQueryClient()).toBe(clientB);
		expect(clientB.getQueryData(createQueryKeys(IDENTITY_B).libraries)).toEqual({ data: ["b"] });
		const recreatedA = getQueryClientForIdentity(IDENTITY_A);
		expect(recreatedA).not.toBe(clientA);
		expect(recreatedA.getQueryData(createQueryKeys(IDENTITY_A).libraries)).toBeUndefined();
	});

	test("removing a server drops only that server's identities", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(createQueryKeys(IDENTITY_A).libraries, { data: ["a"] });
		const clientA2 = activateQueryIdentity(IDENTITY_A2);
		clientA2.setQueryData(createQueryKeys(IDENTITY_A2).libraries, { data: ["a2"] });
		const clientB = activateQueryIdentity(IDENTITY_B);
		clientB.setQueryData(createQueryKeys(IDENTITY_B).libraries, { data: ["b"] });

		dropQueryServer(SERVER_A);

		expect(getQueryClientForIdentity(IDENTITY_A)).not.toBe(clientA);
		expect(getQueryClientForIdentity(IDENTITY_A2)).not.toBe(clientA2);
		expect(clientB.getQueryData(createQueryKeys(IDENTITY_B).libraries)).toEqual({ data: ["b"] });
		expect(identityKey(currentQueryClient() === clientB ? IDENTITY_B : IDENTITY_A)).toBe(identityKey(IDENTITY_B));
	});
});

describe("realtime invalidation", () => {
	test("settings:changed invalidates no me-subtree key", () => {
		const keys = createQueryKeys(IDENTITY_A);
		expect(queryKeysForRealtimeEvent({ type: "settings:changed", data: { keys: ["streaming.x"] } }, IDENTITY_A, keys)).toEqual([]);
	});

	test("playback session end invalidates exactly continue-watching and playback sessions", async () => {
		const client = activateQueryIdentity(IDENTITY_A);
		const keys = createQueryKeys(IDENTITY_A);
		client.setQueryData(keys.continueWatching, { data: [] });
		client.setQueryData(keys.playbackSessions, { data: [] });
		client.setQueryData(keys.notifications, { data: [] });
		client.setQueryData([...keys.me, "history"], { data: [] });

		const invalidations = queryKeysForRealtimeEvent({ type: "playback:session:ended", data: { sessionId: "s1" } }, IDENTITY_A, keys);
		expect(invalidations).toEqual([keys.continueWatching, keys.playbackSessions]);

		for (const key of invalidations) await client.invalidateQueries({ queryKey: [...key] });

		expect(client.getQueryState(keys.continueWatching)?.isInvalidated).toBe(true);
		expect(client.getQueryState(keys.playbackSessions)?.isInvalidated).toBe(true);
		expect(client.getQueryState(keys.notifications)?.isInvalidated).toBe(false);
		expect(client.getQueryState([...keys.me, "history"])?.isInvalidated).toBe(false);
	});

	test("a download-completed notification also invalidates downloads, a plain one does not", () => {
		const keys = createQueryKeys(IDENTITY_A);
		expect(queryKeysForRealtimeEvent({ type: "notification:created", data: { type: "download_completed" } }, IDENTITY_A, keys)).toEqual([
			keys.notifications,
			keys.downloads,
		]);
		expect(queryKeysForRealtimeEvent({ type: "notification:created", data: { type: "system" } }, IDENTITY_A, keys)).toEqual([
			keys.notifications,
		]);
	});
});

describe("provider client after session expiry", () => {
	// No component renderer exists in this repo (see accessibility-primitives.test.ts), so
	// AppRoot's client activation is pinned at the source: revocation drops the identity
	// client while serverId and activeProfileId stay put, so a memoized provider client
	// would keep the dropped instance; activating per render keeps it aligned.
	test("AppRoot activates its provider client per render instead of memoizing it", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/common/ui/app-root.tsx"), "utf8").replace(/\s+/g, "");
		expect(source).toContain("constqueryClient=activateQueryIdentity(normalizeIdentity({serverId,profileId:activeProfileId}));");
		expect(source).not.toContain("useMemo");
	});
});

describe("per-identity SDK client binding", () => {
	test("a resource captured under one identity keeps that server and its cookie after a switch", async () => {
		const idA = await signIn(SERVER_A, "tok-a", "profile-a");
		const idB = await signIn(SERVER_B, "tok-b", "profile-b");
		await sessionController.switchServer(idA);

		const me = reelvault.me;
		await sessionController.switchServer(idB);
		requests.length = 0;

		await me.get();
		expect(requests).toEqual([{ url: `${SERVER_A}/v1/me`, cookie: "better-auth.session_token=tok-a; current_profile_id=profile-a" }]);

		requests.length = 0;
		await reelvault.me.get();
		expect(requests).toEqual([{ url: `${SERVER_B}/v1/me`, cookie: "better-auth.session_token=tok-b; current_profile_id=profile-b" }]);
	});

	test("clients are stable per server and recreated after a drop", async () => {
		const idA = await signIn(SERVER_A, "tok-a", "profile-a");
		const idB = await signIn(SERVER_B, "tok-b", "profile-b");

		const clientA = clientForServerId(idA);
		expect(clientForServerId(idA)).toBe(clientA);
		expect(clientForServerId(idB)).not.toBe(clientA);

		dropServerClient(idA);
		expect(clientForServerId(idA)).not.toBe(clientA);
	});

	test("a standard client retry after a profile switch is refused instead of resending under the new profile", async () => {
		await signIn(SERVER_A, "tok-a", "profile-a");
		const me = reelvault.me;
		let calls = 0;
		const switchingFetch = Object.assign(
			async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
				requests.push({ url: urlOf(input), cookie: new Headers(init?.headers).get("cookie") });
				calls += 1;
				if (calls === 1) {
					await sessionController.setProfile("profile-2");
					return Response.json({ code: "server.unavailable", message: "try later" }, { status: 503 });
				}
				return Response.json({ user: { id: "user-a" }, profile: { id: "profile-2" } });
			},
			{ preconnect: () => undefined },
		);
		globalThis.fetch = switchingFetch;
		try {
			let caught: unknown;
			try {
				await me.updatePlaybackProgress("file-1", { position: 120 });
			} catch (error) {
				caught = error;
			}
			expect(caught).toMatchObject({
				name: "NetworkError",
				cause: { message: expect.stringContaining("no longer current") },
			});
			expect(requests).toEqual([
				{ url: `${SERVER_A}/v1/me/playback-progress/file-1`, cookie: "better-auth.session_token=tok-a; current_profile_id=profile-a" },
			]);

			requests.length = 0;
			await reelvault.me.get();
			expect(requests).toEqual([{ url: `${SERVER_A}/v1/me`, cookie: "better-auth.session_token=tok-a; current_profile_id=profile-2" }]);
		} finally {
			globalThis.fetch = fetchMock;
		}
	}, 10_000);

	test("sessionController identity and per-server cookies follow the stored jars", async () => {
		const idA = await signIn(SERVER_A, "tok-a", "profile-a");
		const idB = await signIn(SERVER_B, "tok-b", "profile-b");
		await sessionController.switchServer(idA);

		expect(sessionController.identity).toEqual({ serverId: idA, profileId: "profile-a" });
		expect(sessionController.cookieHeaderForServer(idB)).toContain("better-auth.session_token=tok-b");
		expect(sessionController.cookieHeaderForServer(idB)).toContain("current_profile_id=profile-b");
		expect(sessionController.isSameOriginForServer(`${SERVER_B}/v1/me`, idB)).toBe(true);
		expect(sessionController.isSameOriginForServer(`${SERVER_B}/v1/me`, idA)).toBe(false);
	});
});

afterAll(() => {
	globalThis.fetch = originalFetch;
});
