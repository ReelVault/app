import { describe, expect, test } from "bun:test";

import type { PersistentStore } from "@/common/api/persistent-store";
import { SessionController } from "@/common/api/session-controller";
import { serverJarKey, STORAGE_KEYS } from "@/common/api/storage-keys";

import { InMemoryPersistentStore } from "./fixtures/in-memory-persistent-store";

interface PendingWrite {
	value: string;
	settled: boolean;
	settle: () => void;
	rejectPending: (error: Error) => void;
}

/** A store whose writes complete only when the test settles them. */
class DeferredStore implements PersistentStore {
	private readonly entries = new Map<string, string>();
	private readonly pendingWrites: PendingWrite[] = [];

	get pendingCount(): number {
		return this.pendingWrites.filter((entry) => !entry.settled).length;
	}

	get(key: string): Promise<string | undefined> {
		return Promise.resolve(this.entries.get(key));
	}

	set(key: string, value: string): Promise<void> {
		return new Promise<void>((resolve, reject) => {
			const pending: PendingWrite = { value, settled: false, settle: () => undefined, rejectPending: () => undefined };
			pending.settle = () => {
				pending.settled = true;
				this.entries.set(key, value);
				resolve();
			};
			pending.rejectPending = (error) => {
				pending.settled = true;
				reject(error);
			};
			this.pendingWrites.push(pending);
		});
	}

	/** Settles the oldest unsettled write successfully, as a secure store completing in order would. */
	settleOldest(): boolean {
		const pending = this.pendingWrites.find((entry) => !entry.settled);
		if (pending === undefined) return false;
		pending.settle();
		return true;
	}

	/** Rejects the oldest unsettled write, like a single locked secure-store write. */
	rejectOldest(): boolean {
		const pending = this.pendingWrites.find((entry) => !entry.settled);
		if (pending === undefined) return false;
		pending.rejectPending(new Error("secure store locked"));
		return true;
	}

	remove(key: string): Promise<void> {
		this.entries.delete(key);
		return Promise.resolve();
	}

	/** Settles writes newest-first, as a slow secure store could complete parallel writes. */
	async drainWritesInReverse(): Promise<void> {
		let emptyRounds = 0;
		for (let attempt = 0; attempt < 200; attempt += 1) {
			const pending = this.pendingWrites.findLast((entry) => !entry.settled);
			if (pending === undefined) {
				emptyRounds += 1;
				if (emptyRounds >= 2) return;
			} else {
				emptyRounds = 0;
				pending.settle();
			}
			await new Promise<void>((resolve) => {
				setTimeout(resolve, 0);
			});
		}
		throw new Error("writes never drained");
	}
}

/** An in-memory store that records the key of every write. */
class RecordingStore extends InMemoryPersistentStore {
	readonly setKeys: string[] = [];

	override async set(key: string, value: string): Promise<void> {
		this.setKeys.push(key);
		await super.set(key, value);
	}
}

async function waitForPendingWrites(store: DeferredStore, count: number): Promise<void> {
	for (let attempt = 0; attempt < 200; attempt += 1) {
		if (store.pendingCount >= count) return;
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});
	}
	throw new Error(`pending writes never reached ${count}`);
}

async function settleOperation(store: DeferredStore, operation: Promise<unknown>): Promise<void> {
	await store.drainWritesInReverse();
	await operation;
}

/** A store whose writes reject while `failWrites` is set, like a locked secure store. */
class FlakyWriteStore extends InMemoryPersistentStore {
	failWrites = false;

	override set(key: string, value: string): Promise<void> {
		if (this.failWrites) return Promise.reject(new Error("secure store locked"));
		return super.set(key, value);
	}
}
describe("SessionController", () => {
	test("starts empty", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		expect(controller.snapshot).toBeUndefined();
		expect(controller.listServers()).toHaveLength(0);
	});

	test("addServer registers and activates", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		const id = await controller.addServer("http://192.168.1.10:3030");
		expect(id).toBe("http://192.168.1.10:3030");
		expect(controller.serverUrl).toBe("http://192.168.1.10:3030");
		expect(controller.listServers()).toHaveLength(1);
	});

	test("addServer deduplicates by origin", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://server:3030");
		const id = await controller.addServer("http://server:3030/");
		expect(controller.listServers()).toHaveLength(1);
		expect(id).toBe("http://server:3030");
	});

	test("session survives round-trip through the store", async () => {
		const store = new InMemoryPersistentStore();
		const first = new SessionController(store);
		await first.hydrate();
		await first.addServer("http://server:3030");
		await first.applySetCookie("better-auth.session_token=tok.sig; Path=/");

		const second = new SessionController(store);
		await second.hydrate();
		expect(second.serverUrl).toBe("http://server:3030");
		expect(second.getCookieHeader()).toBe("better-auth.session_token=tok.sig");
	});

	test("switchServer restores that server's jar", async () => {
		const store = new InMemoryPersistentStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("current_profile_id=pA; Path=/");
		const idB = await controller.addServer("http://b:2");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");

		await controller.switchServer(idA);
		expect(controller.getCookieHeader()).toBe("current_profile_id=pA");
		await controller.switchServer(idB);
		expect(controller.getCookieHeader()).toBeUndefined();
		expect(idA).not.toBe(idB);
	});

	test("removeServer of active falls back to another server", async () => {
		const store = new InMemoryPersistentStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		const idB = await controller.addServer("http://b:2");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await controller.switchServer(idA);
		await controller.removeServer(idA);
		expect(controller.serverUrl).toBe("http://b:2");
		expect(controller.listServers()).toHaveLength(1);
	});

	test("clearSession keeps the server entry but wipes cookies", async () => {
		const store = new InMemoryPersistentStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tok; Path=/");
		await controller.clearSession();
		expect(controller.getCookieHeader()).toBeUndefined();
		expect(controller.listServers()).toHaveLength(1);
	});

	test("setSessionToken writes only the cookie name the server's scheme uses", async () => {
		const plain = new SessionController(new InMemoryPersistentStore());
		await plain.hydrate();
		await plain.addServer("http://a:1");
		await plain.setSessionToken("tok");
		expect(plain.getCookieHeader()).toBe("better-auth.session_token=tok");

		const secure = new SessionController(new InMemoryPersistentStore());
		await secure.hydrate();
		await secure.addServer("https://a:1");
		await secure.setSessionToken("tok");
		expect(secure.getCookieHeader()).toBe("__Secure-better-auth.session_token=tok");
	});

	test("setSessionToken drops the other variant an older version wrote", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("__Secure-better-auth.session_token=old; Path=/");
		await controller.setSessionToken("tok");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok");
	});

	test("a jar holding both variants sends only the one matching the scheme", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=plain; Path=/");
		await controller.applySetCookie("__Secure-better-auth.session_token=secure; Path=/");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=plain");

		const secure = new SessionController(new InMemoryPersistentStore());
		await secure.hydrate();
		await secure.addServer("https://a:1");
		await secure.applySetCookie("better-auth.session_token=plain; Path=/");
		await secure.applySetCookie("__Secure-better-auth.session_token=secure; Path=/");
		expect(secure.getCookieHeader()).toBe("__Secure-better-auth.session_token=secure");
	});

	test("ensureSessionToken prefers captured signed cookie", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=raw.sig; Path=/");
		await controller.ensureSessionToken("raw");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=raw.sig");
	});

	test("applySetCookie ignores foreign cookies and expiry removes entries", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		expect(await controller.applySetCookie("foreign=1; Path=/")).toBe(false);
		await controller.applySetCookie("profile_unlock=t; Path=/");
		await controller.applySetCookie("profile_unlock=t; Path=/; Max-Age=0");
		expect(controller.getCookieHeader()).toBeUndefined();
	});

	test("isSameOrigin guards capture", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(false);
		await controller.addServer("http://a:1");
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(true);
		expect(controller.isSameOrigin("http://b:2/v1/me")).toBe(false);
	});

	test("a legacy v1 session is not carried over and its entry is dropped", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"reelvault.session.v1",
			JSON.stringify({ serverUrl: "http://legacy:3030", cookieJar: { "better-auth.session_token": "old" } }),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.serverUrl).toBeUndefined();
		expect(controller.getCookieHeader()).toBeUndefined();
		expect(controller.listServers()).toHaveLength(0);
		expect(await store.get("reelvault.session.v1")).toBeUndefined();
	});

	test("the legacy v1 cleanup is best-effort and never blocks hydration", async () => {
		class FailingRemoveStore extends InMemoryPersistentStore {
			override remove(_key: string): Promise<void> {
				return Promise.reject(new Error("secure store locked"));
			}
		}
		const controller = new SessionController(new FailingRemoveStore());
		await controller.hydrate();
		expect(controller.snapshot).toBeUndefined();
		expect(controller.listServers()).toHaveLength(0);
	});

	test("the legacy v1 entry is left alone when servers.v2 exists", async () => {
		const store = new InMemoryPersistentStore();
		const first = new SessionController(store);
		await first.hydrate();
		await first.addServer("http://a:1");
		await store.set(
			"reelvault.session.v1",
			JSON.stringify({ serverUrl: "http://legacy:3030", cookieJar: { "better-auth.session_token": "old" } }),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.serverUrl).toBe("http://a:1");
		expect(await store.get("reelvault.session.v1")).toBeDefined();
	});

	test("cached cookie header follows cookie rotation", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tok1; Path=/");
		// Prime the cached header and origin.
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok1");
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(true);

		await controller.applySetCookie("better-auth.session_token=tok2; Path=/");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok2");

		await controller.setSessionToken("tok3");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok3");

		await controller.setProfile("p1", "unlock1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok3; current_profile_id=p1; profile_unlock=unlock1");
	});

	test("cached origin and header follow a server switch", async () => {
		const store = new InMemoryPersistentStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const idB = await controller.addServer("http://b:2");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		// Prime the cached origin and header for server B.
		expect(controller.isSameOrigin("http://b:2/v1/me")).toBe(true);
		expect(controller.getCookieHeader()).toBeUndefined();

		await controller.switchServer(idA);
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(true);
		expect(controller.isSameOrigin("http://b:2/v1/me")).toBe(false);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");

		await controller.switchServer(idB);
		expect(controller.isSameOrigin("http://b:2/v1/me")).toBe(true);
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(false);
		expect(controller.getCookieHeader()).toBeUndefined();

		await controller.switchServer(idA);
		await controller.clearSession();
		expect(controller.getCookieHeader()).toBeUndefined();
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(true);
	});

	test("parallel cookie rotations persist the newest snapshot, not an older one finishing last", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();

		const added = controller.addServer("http://a:1");
		const first = controller.applySetCookie("better-auth.session_token=T1; Path=/");
		const second = controller.applySetCookie("better-auth.session_token=T2; Path=/");
		await store.drainWritesInReverse();
		await Promise.all([added, first, second]);

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=T2");
	});

	test("currentProfileId follows the profile cookie in the jar", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		expect(controller.currentProfileId).toBeUndefined();
		await controller.setProfile("p1", "unlock1");
		expect(controller.currentProfileId).toBe("p1");
		await controller.applySetCookie("current_profile_id=p2; Path=/");
		expect(controller.currentProfileId).toBe("p2");
		await controller.clearSession();
		expect(controller.currentProfileId).toBeUndefined();
	});

	test("hydrate restores a stored server whose record has no cookieJar", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [{ id: "http://a:1", serverUrl: "http://a:1", userLabel: undefined, lastUsedAt: "2026-01-01T00:00:00.000Z" }],
				activeId: "http://a:1",
			}),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.serverUrl).toBe("http://a:1");
		expect(controller.getCookieHeader()).toBeUndefined();
		expect(controller.currentProfileId).toBeUndefined();
	});

	test("hydrate drops a stored cookie value that would inject another cookie", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{
						id: "http://a:1",
						serverUrl: "http://a:1",
						userLabel: undefined,
						cookieJar: { "better-auth.session_token": "tok; current_profile_id=evil", current_profile_id: 42 },
						lastUsedAt: "2026-01-01T00:00:00.000Z",
					},
				],
				activeId: "http://a:1",
			}),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.getCookieHeader()).toBeUndefined();
		expect(controller.currentProfileId).toBeUndefined();
	});

	test("setUserLabel persists on active server", async () => {
		const store = new InMemoryPersistentStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.setUserLabel("user@example.com");
		expect(controller.listServers()[0]?.userLabel).toBe("user@example.com");
	});

	test("splits a legacy v2 blob into the index and per-server jars on first boot", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{
						id: "http://a:1",
						serverUrl: "http://a:1",
						userLabel: "alice@example.com",
						cookieJar: { "better-auth.session_token": "tokA" },
						lastUsedAt: "2026-01-01T00:00:00.000Z",
					},
					{
						id: "http://b:2",
						serverUrl: "http://b:2",
						userLabel: undefined,
						cookieJar: { current_profile_id: "pB" },
						lastUsedAt: "2026-02-01T00:00:00.000Z",
					},
				],
				activeId: "http://b:2",
			}),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.listServers()).toHaveLength(2);
		expect(controller.serverUrl).toBe("http://b:2");
		expect(controller.getCookieHeader()).toBe("current_profile_id=pB");
		expect(await controller.switchServer("http://a:1")).toBe(true);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");

		expect(await store.get("servers.v2")).toBeUndefined();
		const index: unknown = JSON.parse(await store.get("servers.index").then((raw) => raw ?? "null"));
		expect(index).toMatchObject({ version: 1, activeId: "http://a:1" });
		if (typeof index !== "object" || index === null || !("servers" in index) || !Array.isArray(index.servers))
			throw new Error("index missing servers");
		for (const entry of index.servers) {
			expect(entry).not.toHaveProperty("cookieJar");
		}
		const jarA: unknown = JSON.parse(await store.get(serverJarKey("http://a:1")).then((raw) => raw ?? "null"));
		expect(jarA).toEqual({ version: 1, cookieJar: { "better-auth.session_token": "tokA" } });
		const jarB: unknown = JSON.parse(await store.get(serverJarKey("http://b:2")).then((raw) => raw ?? "null"));
		expect(jarB).toEqual({ version: 1, cookieJar: { current_profile_id: "pB" } });
	});

	test("hydrate drops only the invalid entries of a legacy v2 blob", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{
						id: "http://a:1",
						serverUrl: "http://a:1",
						userLabel: undefined,
						cookieJar: { "better-auth.session_token": "tokA" },
						lastUsedAt: "2026-01-01T00:00:00.000Z",
					},
					{ id: 42, serverUrl: "http://broken:9", lastUsedAt: "2026-03-01T00:00:00.000Z" },
					{ id: "http://no-url:9", lastUsedAt: "2026-03-01T00:00:00.000Z" },
					{
						id: "http://b:2",
						serverUrl: "http://b:2",
						userLabel: undefined,
						cookieJar: { "better-auth.session_token": "tokB" },
						lastUsedAt: "2026-02-01T00:00:00.000Z",
					},
				],
				activeId: "http://broken:9",
			}),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.listServers().map((server) => server.id)).toEqual(["http://b:2", "http://a:1"]);
		await controller.switchServer("http://a:1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
	});

	test("hydrate keeps stored public-HTTP servers, their active selection and their cookie jars", async () => {
		const store = new InMemoryPersistentStore();
		const publicServer = "http://media.example.com:3030";
		await store.set(
			"servers.index",
			JSON.stringify({
				version: 1,
				activeId: publicServer,
				servers: [
					{ id: publicServer, serverUrl: publicServer, lastUsedAt: "2026-02-01T00:00:00.000Z" },
					{ id: "https://media.example.com", serverUrl: "https://media.example.com", lastUsedAt: "2026-01-01T00:00:00.000Z" },
				],
			}),
		);
		await store.set(serverJarKey(publicServer), JSON.stringify({ version: 1, cookieJar: { "better-auth.session_token": "tok-http" } }));
		await store.set(serverJarKey("https://media.example.com"), JSON.stringify({ version: 1, cookieJar: {} }));
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.listServers().map((server) => server.id)).toEqual([publicServer, "https://media.example.com"]);
		expect(controller.serverUrl).toBe(publicServer);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok-http");
		expect(await store.get(serverJarKey(publicServer))).toContain("tok-http");
	});

	test("a corrupt jar in the new index signs out only that server", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"servers.index",
			JSON.stringify({
				version: 1,
				activeId: "http://a:1",
				servers: [
					{ id: "http://a:1", serverUrl: "http://a:1", lastUsedAt: "2026-02-01T00:00:00.000Z" },
					{ id: "http://b:2", serverUrl: "http://b:2", lastUsedAt: "2026-01-01T00:00:00.000Z" },
					{ id: 123, serverUrl: "http://broken:9", lastUsedAt: "2026-03-01T00:00:00.000Z" },
				],
			}),
		);
		await store.set(serverJarKey("http://a:1"), JSON.stringify({ version: 1, cookieJar: { "better-auth.session_token": "tokA" } }));
		await store.set(serverJarKey("http://b:2"), "{oops");
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.listServers().map((server) => server.id)).toEqual(["http://a:1", "http://b:2"]);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		await controller.switchServer("http://b:2");
		expect(controller.serverUrl).toBe("http://b:2");
		expect(controller.getCookieHeader()).toBeUndefined();
	});

	test("a corrupt index falls back to the legacy v2 blob", async () => {
		const store = new InMemoryPersistentStore();
		await store.set("servers.index", "{oops");
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{
						id: "http://a:1",
						serverUrl: "http://a:1",
						userLabel: undefined,
						cookieJar: { "better-auth.session_token": "tokA" },
						lastUsedAt: "2026-01-01T00:00:00.000Z",
					},
				],
				activeId: "http://a:1",
			}),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.serverUrl).toBe("http://a:1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		const indexRaw = await store.get("servers.index");
		if (indexRaw === undefined) throw new Error("index was not rewritten");
		const index: unknown = JSON.parse(indexRaw);
		expect(index).toMatchObject({ version: 1, activeId: "http://a:1" });
		expect(await store.get("servers.v2")).toBeUndefined();
	});

	test("an index with a missing jar falls back to the legacy blob instead of deleting it", async () => {
		const store = new InMemoryPersistentStore();
		// Interrupted migration disk state: the index landed but one jar did not,
		// while the legacy source still holds the real cookies.
		await store.set(
			"servers.index",
			JSON.stringify({
				version: 1,
				activeId: "http://a:1",
				servers: [
					{ id: "http://a:1", serverUrl: "http://a:1", lastUsedAt: "2026-01-01T00:00:00.000Z" },
					{ id: "http://b:2", serverUrl: "http://b:2", lastUsedAt: "2026-02-01T00:00:00.000Z" },
				],
			}),
		);
		await store.set(serverJarKey("http://a:1"), JSON.stringify({ version: 1, cookieJar: { "better-auth.session_token": "tok-stale" } }));
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{
						id: "http://a:1",
						serverUrl: "http://a:1",
						cookieJar: { "better-auth.session_token": "tokA" },
						lastUsedAt: "2026-01-01T00:00:00.000Z",
					},
					{
						id: "http://b:2",
						serverUrl: "http://b:2",
						cookieJar: { current_profile_id: "pB" },
						lastUsedAt: "2026-02-01T00:00:00.000Z",
					},
				],
				activeId: "http://b:2",
			}),
		);

		const controller = new SessionController(store);
		await controller.hydrate();

		// The legacy blob was the source of truth, not the partial index.
		expect(controller.serverUrl).toBe("http://b:2");
		expect(controller.getCookieHeader()).toBe("current_profile_id=pB");
		await controller.switchServer("http://a:1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		// The completed migration rewrote every jar and only then dropped the legacy blob.
		expect(await store.get(serverJarKey("http://b:2"))).toBeDefined();
		expect(await store.get("servers.v2")).toBeUndefined();
	});

	test("persist writes the server jars before the index that lists them", async () => {
		const store = new RecordingStore();
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{
						id: "http://a:1",
						serverUrl: "http://a:1",
						cookieJar: { "better-auth.session_token": "tokA" },
						lastUsedAt: "2026-01-01T00:00:00.000Z",
					},
					{
						id: "http://b:2",
						serverUrl: "http://b:2",
						cookieJar: { current_profile_id: "pB" },
						lastUsedAt: "2026-02-01T00:00:00.000Z",
					},
				],
				activeId: "http://b:2",
			}),
		);
		store.setKeys.length = 0;

		const controller = new SessionController(store);
		await controller.hydrate();

		const indexAt = store.setKeys.indexOf("servers.index");
		expect(indexAt).toBeGreaterThan(store.setKeys.indexOf(serverJarKey("http://a:1")));
		expect(indexAt).toBeGreaterThan(store.setKeys.indexOf(serverJarKey("http://b:2")));
		expect(store.setKeys.at(-1)).toBe("servers.index");
	});

	test("legacy v1 session is dropped once and the cleanup stays idempotent", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"reelvault.session.v1",
			JSON.stringify({ serverUrl: "http://legacy:3030", cookieJar: { "better-auth.session_token": "old" } }),
		);
		const first = new SessionController(store);
		await first.hydrate();
		expect(first.serverUrl).toBeUndefined();
		expect(await store.get("reelvault.session.v1")).toBeUndefined();

		const second = new SessionController(store);
		await second.hydrate();
		expect(second.serverUrl).toBeUndefined();
		expect(second.getCookieHeader()).toBeUndefined();
		expect(await store.get("reelvault.session.v1")).toBeUndefined();
	});

	test("a cookie rotation rewrites only that server's jar key", async () => {
		const store = new RecordingStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		await controller.addServer("http://b:2");
		await controller.applySetCookie("better-auth.session_token=tokB; Path=/");

		store.setKeys.length = 0;
		await controller.applySetCookie("better-auth.session_token=tokB2; Path=/");
		expect(store.setKeys).toEqual([serverJarKey("http://b:2")]);
	});

	test("listServers orders by lastUsedAt descending and keeps stored order for equal timestamps", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"servers.v2",
			JSON.stringify({
				servers: [
					{ id: "http://a:1", serverUrl: "http://a:1", userLabel: undefined, lastUsedAt: "2026-01-01T00:00:00.000Z" },
					{ id: "http://b:1", serverUrl: "http://b:1", userLabel: undefined, lastUsedAt: "2026-03-01T00:00:00.000Z" },
					{ id: "http://c:1", serverUrl: "http://c:1", userLabel: undefined, lastUsedAt: "2026-03-01T00:00:00.000Z" },
					{ id: "http://d:1", serverUrl: "http://d:1", userLabel: undefined, lastUsedAt: "2026-02-01T00:00:00.000Z" },
				],
				activeId: "http://a:1",
			}),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.listServers().map((server) => server.serverUrl)).toEqual(["http://b:1", "http://c:1", "http://d:1", "http://a:1"]);
	});

	test("a rejected persist rolls switchServer back to the previous identity", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const idB = await controller.addServer("http://b:2");
		await controller.applySetCookie("better-auth.session_token=tokB; Path=/");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await controller.switchServer(idA);
		// Prime the origin and cookie-header caches for server A.
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(true);
		const orderBefore = controller.listServers().map((server) => server.id);
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.switchServer(idB)).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.activeServer()?.id).toBe(idA);
		expect(controller.serverUrl).toBe("http://a:1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		expect(controller.isSameOrigin("http://a:1/v1/me")).toBe(true);
		expect(controller.isSameOrigin("http://b:2/v1/me")).toBe(false);
		expect(controller.listServers().map((server) => server.id)).toEqual(orderBefore);
		expect(await store.get("servers.v2")).toBe(diskBefore);

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.serverUrl).toBe("http://a:1");
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA");
	});

	test("a rejected persist rolls removeServer of the active server back", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const idB = await controller.addServer("http://b:2");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await controller.switchServer(idA);
		const orderBefore = controller.listServers().map((server) => server.id);
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.removeServer(idA)).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.listServers().map((server) => server.id)).toEqual(orderBefore);
		expect(controller.activeServer()?.id).toBe(idA);
		expect(controller.serverUrl).toBe("http://a:1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		expect(await store.get("servers.v2")).toBe(diskBefore);

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.serverUrl).toBe("http://a:1");
		expect(restored.listServers()).toHaveLength(2);
	});

	test("a failed index write on removeServer keeps the restored jar after the next persist", async () => {
		class IndexFailingStore extends InMemoryPersistentStore {
			failIndexWrites = false;

			override set(key: string, value: string): Promise<void> {
				if (this.failIndexWrites && key === STORAGE_KEYS.serversIndex) return Promise.reject(new Error("secure store locked"));
				return super.set(key, value);
			}
		}

		const store = new IndexFailingStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const idB = await controller.addServer("http://b:2");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await controller.switchServer(idA);

		// Jars land before the index, so the jar removal succeeds on disk and only the index write fails:
		// the rollback restores the server in memory while its jar is already gone from disk.
		store.failIndexWrites = true;
		await expect(controller.removeServer(idA)).rejects.toThrow("secure store locked");
		store.failIndexWrites = false;

		expect(controller.activeServer()?.id).toBe(idA);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");

		await controller.setUserLabel("home");

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.serverUrl).toBe("http://a:1");
		expect(restored.listServers()).toHaveLength(2);
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA");
	});

	test("a failed index write on addServer leaves a consistent index after the next persist", async () => {
		class IndexFailingStore extends InMemoryPersistentStore {
			failIndexWrites = false;

			override set(key: string, value: string): Promise<void> {
				if (this.failIndexWrites && key === STORAGE_KEYS.serversIndex) return Promise.reject(new Error("secure store locked"));
				return super.set(key, value);
			}
		}

		const store = new IndexFailingStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		if (idA === undefined) throw new Error("addServer failed");

		store.failIndexWrites = true;
		await expect(controller.addServer("http://b:2")).rejects.toThrow("secure store locked");
		store.failIndexWrites = false;

		expect(controller.listServers().map((server) => server.id)).toEqual([idA]);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");

		await controller.setUserLabel("home");

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.listServers().map((server) => server.id)).toEqual([idA]);
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA");
	});

	test("a rejected persist rolls addServer of a new server back", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		if (idA === undefined) throw new Error("addServer failed");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.addServer("http://b:2")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.listServers().map((server) => server.id)).toEqual([idA]);
		expect(controller.activeServer()?.id).toBe(idA);
		expect(controller.serverUrl).toBe("http://a:1");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		expect(await store.get("servers.v2")).toBe(diskBefore);
	});

	test("a rejected persist rolls clearSession back to the kept cookies", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.clearSession()).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		expect(controller.listServers()).toHaveLength(1);
		expect(await store.get("servers.v2")).toBe(diskBefore);

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA");
	});

	test("a rejected persist rolls ensureSessionToken back and a retry then stores the token", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.ensureSessionToken("tok")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.getCookieHeader()).toBeUndefined();
		expect(await store.get("servers.v2")).toBe(diskBefore);

		await controller.ensureSessionToken("tok");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok");
	});

	test("a rejected persist rolls setSessionToken back to the kept token", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.setSessionToken("tokB")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA");
		expect(await store.get("servers.v2")).toBe(diskBefore);
	});

	test("a rejected persist rolls setProfile back to the kept profile", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("current_profile_id=p0; Path=/");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.setProfile("p1", "unlock1")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.currentProfileId).toBe("p0");
		expect(controller.getCookieHeader()).toBe("current_profile_id=p0");
		expect(await store.get("servers.v2")).toBe(diskBefore);
	});

	test("a rejected persist rolls setUserLabel back to the kept label", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.setUserLabel("old@example.test");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.setUserLabel("new@example.test")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.listServers()[0]?.userLabel).toBe("old@example.test");
		expect(await store.get("servers.v2")).toBe(diskBefore);
	});

	test("clearSession without rollback keeps the jar cleared when the write fails", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const diskBefore = await store.get("servers.v2");

		store.failWrites = true;
		await expect(controller.clearSession({ rollbackOnFailure: false })).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.getCookieHeader()).toBeUndefined();
		expect(controller.listServers()).toHaveLength(1);
		// The disk still holds the old cookies until the next successful write.
		expect(await store.get("servers.v2")).toBe(diskBefore);

		await controller.applySetCookie("better-auth.session_token=tokB; Path=/");
		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokB");
	});

	test("a failed rotation write is rewritten by the next successful persist", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");

		store.failWrites = true;
		await expect(controller.applySetCookie("better-auth.session_token=tokA2; Path=/")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		// The rotation stays in memory; an index-only write must still catch the disk up.
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA2");

		await controller.setUserLabel("home");

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA2");
	});

	test("a failed no-rollback clearSession is rewritten by the next successful persist", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		await controller.applySetCookie("current_profile_id=p1; Path=/");

		store.failWrites = true;
		await expect(controller.clearSession({ rollbackOnFailure: false })).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(controller.getCookieHeader()).toBeUndefined();

		await controller.setUserLabel("home");

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.getCookieHeader()).toBeUndefined();
	});

	test("a queued write from before a switch does not serialize the new server when the switch write fails", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await settleOperation(store, controller.addServer("http://a:1"));
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokA; Path=/"));
		const idB = await (async () => {
			const added = controller.addServer("http://b:2");
			await settleOperation(store, added);
			return added;
		})();
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokB; Path=/"));
		const idA = controller.listServers().find((server) => server.serverUrl === "http://a:1")?.id;
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await settleOperation(store, controller.switchServer(idA));

		// A blocker write stays pending while a rotation and then the switch queue behind it.
		const blocker = controller.applySetCookie("better-auth.session_token=tokA-blocker; Path=/");
		blocker.catch(() => undefined);
		await waitForPendingWrites(store, 1);
		const rotation = controller.applySetCookie("better-auth.session_token=tokA2; Path=/");
		rotation.catch(() => undefined);
		const switching = controller.switchServer(idB);
		switching.catch(() => undefined);

		expect(store.settleOldest()).toBe(true);
		await waitForPendingWrites(store, 1);
		expect(store.settleOldest()).toBe(true);
		await waitForPendingWrites(store, 1);
		expect(store.rejectOldest()).toBe(true);

		await expect(switching).rejects.toThrow("secure store locked");
		await rotation;
		await blocker;

		expect(controller.activeServer()?.id).toBe(idA);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA2");
		const disk: unknown = JSON.parse((await store.get("servers.index")) ?? "{}");
		expect(disk).toMatchObject({ activeId: idA });
		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.serverUrl).toBe("http://a:1");
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA2");
	});

	test("a rotation from the switched-away server during a failed switch survives the rollback", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await settleOperation(store, controller.addServer("http://a:1"));
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokA; Path=/"));
		const addedB = controller.addServer("http://b:2");
		await settleOperation(store, addedB);
		const idB = await addedB;
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokB; Path=/"));
		const idA = controller.listServers().find((server) => server.serverUrl === "http://a:1")?.id;
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await settleOperation(store, controller.switchServer(idA));

		const switching = controller.switchServer(idB);
		switching.catch(() => undefined);
		await waitForPendingWrites(store, 1);

		// A response from the old server lands while the switch write is still queued.
		const rotation = controller.applySetCookies(["better-auth.session_token=tokA-rotated; Path=/"], { fromServerId: idA });
		rotation.catch(() => undefined);

		expect(store.rejectOldest()).toBe(true);
		await expect(switching).rejects.toThrow("secure store locked");

		// The rollback kept the rotation in memory; its queued write then persists the restored identity.
		expect(controller.activeServer()?.id).toBe(idA);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA-rotated");

		await waitForPendingWrites(store, 1);
		expect(store.settleOldest()).toBe(true);
		await rotation;

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.serverUrl).toBe("http://a:1");
		expect(restored.getCookieHeader()).toBe("better-auth.session_token=tokA-rotated");
	});

	test("a rotation during a failed setProfile keeps the old profile and the rotated token", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await settleOperation(store, controller.addServer("http://a:1"));
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokA; Path=/"));
		await settleOperation(store, controller.applySetCookie("current_profile_id=p0; Path=/"));
		await settleOperation(store, controller.applySetCookie("profile_unlock=u0; Path=/"));

		const selecting = controller.setProfile("p1", "u1");
		selecting.catch(() => undefined);
		await waitForPendingWrites(store, 1);

		// The server rotates the session cookie while the profile write is still queued.
		const rotation = controller.applySetCookie("better-auth.session_token=tokA2; Path=/");
		rotation.catch(() => undefined);

		expect(store.rejectOldest()).toBe(true);
		await expect(selecting).rejects.toThrow("secure store locked");

		// The rollback undoes the profile change but keeps the fresh token from the rotation.
		expect(controller.currentProfileId).toBe("p0");
		expect(controller.getCookieHeader()).toContain("better-auth.session_token=tokA2");
		expect(controller.getCookieHeader()).toContain("profile_unlock=u0");
		expect(controller.getCookieHeader()).not.toContain("current_profile_id=p1");
		expect(controller.getCookieHeader()).not.toContain("profile_unlock=u1");

		await waitForPendingWrites(store, 1);
		expect(store.settleOldest()).toBe(true);
		await rotation;

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.currentProfileId).toBe("p0");
		expect(restored.getCookieHeader()).toContain("better-auth.session_token=tokA2");
		expect(restored.getCookieHeader()).toContain("profile_unlock=u0");
		expect(restored.getCookieHeader()).not.toContain("current_profile_id=p1");
	});

	test("a rotation during a failed clearSession restores the full jar with the rotated token", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await settleOperation(store, controller.addServer("http://a:1"));
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokA; Path=/"));
		await settleOperation(store, controller.applySetCookie("current_profile_id=p0; Path=/"));
		await settleOperation(store, controller.applySetCookie("profile_unlock=u0; Path=/"));

		const clearing = controller.clearSession();
		clearing.catch(() => undefined);
		await waitForPendingWrites(store, 1);

		const rotation = controller.applySetCookie("better-auth.session_token=tokA2; Path=/");
		rotation.catch(() => undefined);

		expect(store.rejectOldest()).toBe(true);
		await expect(clearing).rejects.toThrow("secure store locked");

		// The rollback brings back the whole pre-clear jar, with only the token rotated.
		expect(controller.getCookieHeader()).toContain("better-auth.session_token=tokA2");
		expect(controller.getCookieHeader()).toContain("current_profile_id=p0");
		expect(controller.getCookieHeader()).toContain("profile_unlock=u0");

		await waitForPendingWrites(store, 1);
		expect(store.settleOldest()).toBe(true);
		await rotation;

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.getCookieHeader()).toContain("better-auth.session_token=tokA2");
		expect(restored.getCookieHeader()).toContain("current_profile_id=p0");
		expect(restored.getCookieHeader()).toContain("profile_unlock=u0");
	});

	test("a rotation during a failed save after re-login does not revive the previous user's profile cookies", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await settleOperation(store, controller.addServer("http://a:1"));
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokA; Path=/"));
		await settleOperation(store, controller.applySetCookie("current_profile_id=pA; Path=/"));
		await settleOperation(store, controller.applySetCookie("profile_unlock=uA; Path=/"));
		await settleOperation(store, controller.clearSession());
		await settleOperation(store, controller.ensureSessionToken("tokB"));
		expect(controller.currentProfileId).toBeUndefined();

		const labeling = controller.setUserLabel("userB@example.test");
		labeling.catch(() => undefined);
		await waitForPendingWrites(store, 1);

		// Only the token rotates while the label write is still queued.
		const rotation = controller.applySetCookie("better-auth.session_token=tokB2; Path=/");
		rotation.catch(() => undefined);

		expect(store.rejectOldest()).toBe(true);
		await expect(labeling).rejects.toThrow("secure store locked");

		// The rollback keeps the rotated token but must not resurrect user A's profile cookies.
		expect(controller.currentProfileId).toBeUndefined();
		expect(controller.getCookieHeader()).toContain("better-auth.session_token=tokB2");
		expect(controller.getCookieHeader()).not.toContain("current_profile_id=pA");
		expect(controller.getCookieHeader()).not.toContain("profile_unlock=uA");

		await waitForPendingWrites(store, 1);
		expect(store.settleOldest()).toBe(true);
		await rotation;

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.currentProfileId).toBeUndefined();
		expect(restored.getCookieHeader()).toContain("better-auth.session_token=tokB2");
		expect(restored.getCookieHeader()).not.toContain("current_profile_id=pA");
		expect(restored.getCookieHeader()).not.toContain("profile_unlock=uA");
	});

	test("a token rotation during a failed save keeps the profile an earlier successful pick stored", async () => {
		const store = new DeferredStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await settleOperation(store, controller.addServer("http://a:1"));
		await settleOperation(store, controller.applySetCookie("better-auth.session_token=tokA; Path=/"));
		await settleOperation(store, controller.applySetCookie("current_profile_id=p0; Path=/"));
		await settleOperation(store, controller.applySetCookie("profile_unlock=u0; Path=/"));
		await settleOperation(store, controller.setProfile("p1", "u1"));

		const labeling = controller.setUserLabel("user@example.test");
		labeling.catch(() => undefined);
		await waitForPendingWrites(store, 1);

		const rotation = controller.applySetCookie("better-auth.session_token=tokA2; Path=/");
		rotation.catch(() => undefined);

		expect(store.rejectOldest()).toBe(true);
		await expect(labeling).rejects.toThrow("secure store locked");

		// Only the token changed in the rotation delta, so the snapshot's p1/u1 win over the stale p0/u0 entries.
		expect(controller.currentProfileId).toBe("p1");
		expect(controller.getCookieHeader()).toContain("better-auth.session_token=tokA2");
		expect(controller.getCookieHeader()).toContain("current_profile_id=p1");
		expect(controller.getCookieHeader()).toContain("profile_unlock=u1");
		expect(controller.getCookieHeader()).not.toContain("current_profile_id=p0");
		expect(controller.getCookieHeader()).not.toContain("profile_unlock=u0");

		await waitForPendingWrites(store, 1);
		expect(store.settleOldest()).toBe(true);
		await rotation;

		const restored = new SessionController(store);
		await restored.hydrate();
		expect(restored.currentProfileId).toBe("p1");
		expect(restored.getCookieHeader()).toContain("better-auth.session_token=tokA2");
		expect(restored.getCookieHeader()).not.toContain("current_profile_id=p0");
	});

	test("a failed rotation write still notifies listeners with the rotated header", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");

		const seen: Array<string | undefined> = [];
		controller.subscribe(() => {
			seen.push(controller.getCookieHeader());
		});

		store.failWrites = true;
		await expect(controller.applySetCookie("better-auth.session_token=tokA2; Path=/")).rejects.toThrow("secure store locked");
		store.failWrites = false;

		// The in-memory jar kept the rotation, so the listener sees the new header exactly once.
		expect(seen).toEqual(["better-auth.session_token=tokA2"]);

		await controller.applySetCookie("better-auth.session_token=tokA3; Path=/");
		expect(seen).toEqual(["better-auth.session_token=tokA2", "better-auth.session_token=tokA3"]);
	});

	test("a failed no-rollback clearSession write still notifies listeners with the cleared header", async () => {
		const store = new FlakyWriteStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");

		const seen: Array<string | undefined> = [];
		controller.subscribe(() => {
			seen.push(controller.getCookieHeader());
		});

		store.failWrites = true;
		await expect(controller.clearSession({ rollbackOnFailure: false })).rejects.toThrow("secure store locked");
		store.failWrites = false;

		expect(seen).toEqual([undefined]);
		expect(controller.getCookieHeader()).toBeUndefined();
	});
});
