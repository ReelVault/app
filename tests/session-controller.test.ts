import { describe, expect, test } from "bun:test";
import { InMemoryPersistentStore, type PersistentStore } from "@/common/api/persistent-store";
import { SessionController } from "@/common/api/session-controller";

interface PendingWrite {
	value: string;
	settled: boolean;
	settle: () => void;
}

/** A store whose writes complete only when the test settles them. */
class DeferredStore implements PersistentStore {
	private readonly entries = new Map<string, string>();
	private readonly pendingWrites: PendingWrite[] = [];

	get(key: string): Promise<string | undefined> {
		return Promise.resolve(this.entries.get(key));
	}

	set(key: string, value: string): Promise<void> {
		return new Promise<void>((resolve) => {
			const pending: PendingWrite = { value, settled: false, settle: () => undefined };
			pending.settle = () => {
				pending.settled = true;
				this.entries.set(key, value);
				resolve();
			};
			this.pendingWrites.push(pending);
		});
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

	test("setSessionToken writes both cookie names", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.setSessionToken("tok");
		const header = controller.getCookieHeader();
		expect(header).toContain("better-auth.session_token=tok");
		expect(header).toContain("__Secure-better-auth.session_token=tok");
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

	test("migrates legacy v1 session", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"reelvault.session.v1",
			JSON.stringify({ serverUrl: "http://legacy:3030", cookieJar: { "better-auth.session_token": "old" } }),
		);
		const controller = new SessionController(store);
		await controller.hydrate();
		expect(controller.serverUrl).toBe("http://legacy:3030");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=old");
		expect(await store.get("reelvault.session.v1")).toBeUndefined();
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
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok3; __Secure-better-auth.session_token=tok3");

		await controller.setProfile("p1", "unlock1");
		expect(controller.getCookieHeader()).toBe(
			"better-auth.session_token=tok3; __Secure-better-auth.session_token=tok3; current_profile_id=p1; profile_unlock=unlock1",
		);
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
		const jarA: unknown = JSON.parse(await store.get("server.http://a:1.jar").then((raw) => raw ?? "null"));
		expect(jarA).toEqual({ version: 1, cookieJar: { "better-auth.session_token": "tokA" } });
		const jarB: unknown = JSON.parse(await store.get("server.http://b:2.jar").then((raw) => raw ?? "null"));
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
		await store.set("server.http://a:1.jar", JSON.stringify({ version: 1, cookieJar: { "better-auth.session_token": "tokA" } }));
		await store.set("server.http://b:2.jar", "{oops");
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

	test("legacy v1 session is read once, then served from the new shape", async () => {
		const store = new InMemoryPersistentStore();
		await store.set(
			"reelvault.session.v1",
			JSON.stringify({ serverUrl: "http://legacy:3030", cookieJar: { "better-auth.session_token": "old" } }),
		);
		const first = new SessionController(store);
		await first.hydrate();
		expect(first.serverUrl).toBe("http://legacy:3030");
		expect(await store.get("reelvault.session.v1")).toBeUndefined();
		expect(await store.get("server.http://legacy:3030.jar")).toBeDefined();

		const second = new SessionController(store);
		await second.hydrate();
		expect(second.serverUrl).toBe("http://legacy:3030");
		expect(second.getCookieHeader()).toBe("better-auth.session_token=old");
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
		expect(store.setKeys).toEqual(["server.http://b:2.jar"]);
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
});
