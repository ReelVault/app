import { describe, expect, test } from "bun:test";
import { InMemoryPersistentStore } from "@/common/api/persistent-store";
import { SessionController } from "@/common/api/session-controller";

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

	test("setUserLabel persists on active server", async () => {
		const store = new InMemoryPersistentStore();
		const controller = new SessionController(store);
		await controller.hydrate();
		await controller.addServer("http://a:1");
		await controller.setUserLabel("user@example.com");
		expect(controller.listServers()[0]?.userLabel).toBe("user@example.com");
	});
});
