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
	queryClient,
	queryClientRegistry,
} from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { queryKeysForRealtimeEvent } from "@/common/features/realtime/realtime-invalidations";

const SERVER_A = "http://192.168.1.10:3030";
const SERVER_B = "http://192.168.1.11:3030";
const IDENTITY_A: QueryIdentity = { serverId: SERVER_A, profileId: "profile-a" };
const IDENTITY_B: QueryIdentity = { serverId: SERVER_B, profileId: "profile-b" };
const IDENTITY_A2: QueryIdentity = { serverId: SERVER_A, profileId: "profile-a2" };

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
	for (const server of sessionController.listServers()) {
		await sessionController.removeServer(server.id);
		dropServerClient(server.id);
	}
	requests.length = 0;
});

afterEach(() => {
	queryClientRegistry.clear();
});

async function signIn(serverUrl: string, token: string, profileId: string): Promise<string> {
	const id = await sessionController.addServer(serverUrl);
	if (id === undefined) throw new Error("addServer rejected the URL");
	await sessionController.applySetCookie(`better-auth.session_token=${token}; Path=/`);
	await sessionController.applySetCookie(`current_profile_id=${profileId}; Path=/`);
	return id;
}

describe("plain query keys isolated by client", () => {
	test("key shapes carry no identity segment", () => {
		expect(queryKeys.details("meta-1")).toEqual(["details", "meta-1"]);
		expect(queryKeys.me).toEqual(["me"]);
		expect(queryKeys.continueWatching).toEqual(["continue-watching"]);
		expect(queryKeys.collections).toEqual(["collections"]);
		expect(queryKeys.collectionsByName("x")).toEqual(["collections", "by-name", "x"]);
		expect(queryKeys.popular).toEqual(["metadata", "popular"]);
	});

	test("two identities using the same plain keys do not share data", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(queryKeys.details("meta-1"), { id: "from-a" });
		const clientB = activateQueryIdentity(IDENTITY_B);

		expect(clientB.getQueryData(queryKeys.details("meta-1"))).toBeUndefined();
		expect(getQueryClientForIdentity(IDENTITY_A).getQueryData(queryKeys.details("meta-1"))).toEqual({ id: "from-a" });
		expect(getQueryClientForIdentity(IDENTITY_A2).getQueryData(queryKeys.details("meta-1"))).toBeUndefined();
	});

	test("the imperative proxy lands in the active identity's client", () => {
		activateQueryIdentity(IDENTITY_A);
		queryClient.setQueryData(queryKeys.libraries, { data: ["a"] });
		const clientB = activateQueryIdentity(IDENTITY_B);
		queryClient.setQueryData(queryKeys.libraries, { data: ["b"] });

		expect(clientB.getQueryData(queryKeys.libraries)).toEqual({ data: ["b"] });
		expect(getQueryClientForIdentity(IDENTITY_A).getQueryData(queryKeys.libraries)).toEqual({ data: ["a"] });
	});

	test("a captured client rollback after a switch does not pollute the new identity", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(queryKeys.details("meta-1"), { id: "from-a", optimistic: true });

		// The identity switches while the mutation is in flight; the rollback
		// captured A's client (useQueryClient at mutation time), so writing the
		// previous value through it must not touch B's plain-key entry.
		const clientB = activateQueryIdentity(IDENTITY_B);
		clientA.setQueryData(queryKeys.details("meta-1"), { id: "from-a" });

		expect(clientB.getQueryData(queryKeys.details("meta-1"))).toBeUndefined();
		expect(clientA.getQueryData(queryKeys.details("meta-1"))).toEqual({ id: "from-a" });
	});

	test("invalidation and removal on plain keys affect only their own client", async () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(queryKeys.continueWatching, { data: ["a"] });
		clientA.setQueryData(queryKeys.notifications, { data: ["a"] });
		const clientB = activateQueryIdentity(IDENTITY_B);
		clientB.setQueryData(queryKeys.continueWatching, { data: ["b"] });

		await clientA.invalidateQueries({ queryKey: queryKeys.continueWatching });
		clientA.removeQueries({ queryKey: queryKeys.notifications });

		expect(clientA.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(true);
		expect(clientA.getQueryData(queryKeys.continueWatching)).toEqual({ data: ["a"] });
		expect(clientA.getQueryData(queryKeys.notifications)).toBeUndefined();
		expect(clientB.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(false);
		expect(clientB.getQueryData(queryKeys.continueWatching)).toEqual({ data: ["b"] });
	});
});

describe("per-identity QueryClient LRU", () => {
	test("switching back hits the kept client and its cache", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(queryKeys.libraries, { data: ["a"] });
		activateQueryIdentity(IDENTITY_B);
		currentQueryClient().setQueryData(queryKeys.libraries, { data: ["b"] });

		const switchedBack = activateQueryIdentity(IDENTITY_A);

		expect(switchedBack).toBe(clientA);
		expect(switchedBack.getQueryData(queryKeys.libraries)).toEqual({ data: ["a"] });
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
		expect(recreatedB.getQueryData(queryKeys.libraries)).toBeUndefined();
		expect(activateQueryIdentity(IDENTITY_A)).toBe(clientA);
	});

	test("dropping one identity leaves the others intact", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(queryKeys.libraries, { data: ["a"] });
		const clientB = activateQueryIdentity(IDENTITY_B);
		clientB.setQueryData(queryKeys.libraries, { data: ["b"] });

		dropQueryIdentity(IDENTITY_A);

		expect(currentQueryClient()).toBe(clientB);
		expect(clientB.getQueryData(queryKeys.libraries)).toEqual({ data: ["b"] });
		const recreatedA = getQueryClientForIdentity(IDENTITY_A);
		expect(recreatedA).not.toBe(clientA);
		expect(recreatedA.getQueryData(queryKeys.libraries)).toBeUndefined();
	});

	test("removing a server drops only that server's identities", () => {
		const clientA = activateQueryIdentity(IDENTITY_A);
		clientA.setQueryData(queryKeys.libraries, { data: ["a"] });
		const clientA2 = activateQueryIdentity(IDENTITY_A2);
		clientA2.setQueryData(queryKeys.libraries, { data: ["a2"] });
		const clientB = activateQueryIdentity(IDENTITY_B);
		clientB.setQueryData(queryKeys.libraries, { data: ["b"] });

		dropQueryServer(SERVER_A);

		expect(getQueryClientForIdentity(IDENTITY_A)).not.toBe(clientA);
		expect(getQueryClientForIdentity(IDENTITY_A2)).not.toBe(clientA2);
		expect(clientB.getQueryData(queryKeys.libraries)).toEqual({ data: ["b"] });
		expect(identityKey(currentQueryClient() === clientB ? IDENTITY_B : IDENTITY_A)).toBe(identityKey(IDENTITY_B));
	});
});

describe("realtime invalidation", () => {
	test("settings:changed invalidates no me-subtree key", () => {
		expect(queryKeysForRealtimeEvent({ type: "settings:changed", data: { keys: ["streaming.x"] } }, queryKeys)).toEqual([]);
	});

	test("playback session end invalidates exactly continue-watching and playback sessions", async () => {
		const client = activateQueryIdentity(IDENTITY_A);
		client.setQueryData(queryKeys.continueWatching, { data: [] });
		client.setQueryData(queryKeys.playbackSessions, { data: [] });
		client.setQueryData(queryKeys.notifications, { data: [] });
		client.setQueryData([...queryKeys.me, "history"], { data: [] });
		const other = getQueryClientForIdentity(IDENTITY_B);
		other.setQueryData(queryKeys.continueWatching, { data: [] });

		const invalidations = queryKeysForRealtimeEvent({ type: "playback:session:ended", data: { sessionId: "s1" } }, queryKeys);
		expect(invalidations).toEqual([queryKeys.continueWatching, queryKeys.playbackSessions]);

		for (const key of invalidations) await client.invalidateQueries({ queryKey: [...key] });

		expect(client.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(true);
		expect(client.getQueryState(queryKeys.playbackSessions)?.isInvalidated).toBe(true);
		expect(client.getQueryState(queryKeys.notifications)?.isInvalidated).toBe(false);
		expect(client.getQueryState([...queryKeys.me, "history"])?.isInvalidated).toBe(false);
		// The bound client's invalidations never touch another identity's client.
		expect(other.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(false);
	});

	test("playback progress updated invalidates details progress, Continue Watching and series progress", async () => {
		const client = activateQueryIdentity(IDENTITY_A);
		client.setQueryData([...queryKeys.details("meta-1"), "progress"], { progress: null });
		client.setQueryData(queryKeys.continueWatching, { data: [] });
		client.setQueryData(queryKeys.seriesProgress("meta-1"), { watched: 1, total: 2 });
		client.setQueryData(queryKeys.notifications, { data: [] });

		const invalidations = queryKeysForRealtimeEvent(
			{
				type: "playback:progress:updated",
				data: { mediaFileId: "file-1", position: 120, duration: 600, completed: false },
			},
			queryKeys,
		);
		expect(invalidations).toEqual([["details"], queryKeys.continueWatching, ["series-progress"]]);

		for (const key of invalidations) await client.invalidateQueries({ queryKey: [...key] });

		expect(client.getQueryState([...queryKeys.details("meta-1"), "progress"])?.isInvalidated).toBe(true);
		expect(client.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(true);
		expect(client.getQueryState(queryKeys.seriesProgress("meta-1"))?.isInvalidated).toBe(true);
		expect(client.getQueryState(queryKeys.notifications)?.isInvalidated).toBe(false);
	});

	test("library scan completion invalidates the plain metadata prefix on the bound client only", async () => {
		const client = activateQueryIdentity(IDENTITY_A);
		client.setQueryData(queryKeys.popular, { data: [] });
		client.setQueryData(["metadata", "browse", "f"], { data: [] });
		const other = getQueryClientForIdentity(IDENTITY_B);
		other.setQueryData(queryKeys.popular, { data: [] });

		const invalidations = queryKeysForRealtimeEvent({ type: "library:scan:completed", data: {} }, queryKeys);
		expect(invalidations).toEqual([queryKeys.discover, queryKeys.libraries, ["metadata"]]);

		for (const key of invalidations) await client.invalidateQueries({ queryKey: [...key] });

		expect(client.getQueryState(queryKeys.popular)?.isInvalidated).toBe(true);
		expect(client.getQueryState(["metadata", "browse", "f"])?.isInvalidated).toBe(true);
		expect(other.getQueryState(queryKeys.popular)?.isInvalidated).toBe(false);
	});

	test("a download-completed notification also invalidates downloads, a plain one does not", () => {
		expect(queryKeysForRealtimeEvent({ type: "notification:created", data: { type: "download_completed" } }, queryKeys)).toEqual([
			queryKeys.notifications,
			queryKeys.downloads,
		]);
		expect(queryKeysForRealtimeEvent({ type: "notification:created", data: { type: "system" } }, queryKeys)).toEqual([
			queryKeys.notifications,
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
