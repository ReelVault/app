import { describe, expect, test } from "bun:test";

import { SessionController } from "@/common/api/session-controller";
import type { Fetcher } from "@/common/api/session-fetch";
import { createSessionFetcher } from "@/common/api/session-fetch";

import { InMemoryPersistentStore } from "./fixtures/in-memory-persistent-store";

function makeResponse(setCookies: string[]): Response {
	const headers = new Headers();
	for (const cookie of setCookies) headers.append("set-cookie", cookie);
	return new Response(null, { status: 200, headers });
}

function deferredResponse(): { promise: Promise<Response>; resolve: (response: Response) => void } {
	let settle: (response: Response) => void = () => undefined;
	const promise = new Promise<Response>((resolve) => {
		settle = resolve;
	});
	return { promise, resolve: (response) => settle(response) };
}

describe("createSessionFetcher", () => {
	test("injects cookies and shell header same-origin", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		await controller.applySetCookie("better-auth.session_token=tok; Path=/");
		let seen: RequestInit | undefined;
		const fetcher: Fetcher = (_url, options) => {
			seen = options;
			return Promise.resolve(makeResponse([]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://server:3030/v1/me", { method: "GET" });
		const headers = new Headers(seen?.headers);
		expect(headers.get("Cookie")).toBe("better-auth.session_token=tok");
		expect(headers.get("x-client-shell")).toBe("native");
	});

	test("revalidates same-origin reads and leaves writes, cross-origin and explicit values alone", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		const seen: Array<string | null> = [];
		const fetcher: Fetcher = (_url, options) => {
			seen.push(new Headers(options.headers).get("Cache-Control"));
			return Promise.resolve(makeResponse([]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://server:3030/v1/metadata/1", { method: "GET" });
		await fetchWithSession("http://server:3030/v1/metadata/1", {});
		await fetchWithSession("http://server:3030/v1/me/watchlist/1", { method: "PUT" });
		await fetchWithSession("http://elsewhere:9/v1/metadata/1", { method: "GET" });
		await fetchWithSession("http://server:3030/v1/metadata/1", { method: "GET", headers: { "Cache-Control": "no-cache" } });
		expect(seen).toEqual(["max-age=0", "max-age=0", null, null, "no-cache"]);
	});

	test("skips cookies cross-origin but keeps shell header", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		await controller.applySetCookie("better-auth.session_token=tok; Path=/");
		let seen: RequestInit | undefined;
		const fetcher: Fetcher = (_url, options) => {
			seen = options;
			return Promise.resolve(makeResponse(["current_profile_id=p1; Path=/"]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://elsewhere:9/v1/me", { method: "GET" });
		const headers = new Headers(seen?.headers);
		expect(headers.get("Cookie")).toBeNull();
		expect(headers.get("x-client-shell")).toBe("native");
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok");
	});

	test("captures set-cookie from same-origin response", async () => {
		class CountingStore extends InMemoryPersistentStore {
			writes = 0;
			override set(key: string, value: string): Promise<void> {
				this.writes++;
				return super.set(key, value);
			}
		}

		const store = new CountingStore();
		const controller = new SessionController(store);
		await controller.addServer("http://server:3030");
		const fetcher: Fetcher = () => Promise.resolve(makeResponse(["current_profile_id=p9; Path=/"]));
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://server:3030/v1/profiles/switch", { method: "POST" });
		expect(controller.getCookieHeader()).toBe("current_profile_id=p9");

		store.writes = 0;
		await fetchWithSession("http://server:3030/v1/profiles/switch", { method: "POST" });
		expect(store.writes).toBe(0);
	});

	test("sends the rotated cookie on the next request", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		await controller.applySetCookie("better-auth.session_token=tok1; Path=/");
		const sent: Array<string | null> = [];
		const fetcher: Fetcher = (_url, options) => {
			sent.push(new Headers(options.headers).get("Cookie"));
			return Promise.resolve(makeResponse(["better-auth.session_token=tok2; Path=/"]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://server:3030/v1/me", { method: "GET" });
		await fetchWithSession("http://server:3030/v1/me", { method: "GET" });
		expect(sent).toEqual(["better-auth.session_token=tok1", "better-auth.session_token=tok2"]);
	});

	test("a response in flight during a server switch does not touch the new server jar", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		const idA = await controller.addServer("http://a:1");
		await controller.applySetCookie("better-auth.session_token=tokA; Path=/");
		const idB = await controller.addServer("http://b:2");
		if (idA === undefined || idB === undefined) throw new Error("addServer failed");
		await controller.switchServer(idA);

		const pending = deferredResponse();
		const fetcher: Fetcher = () => pending.promise;
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		const request = fetchWithSession("http://a:1/v1/me", { method: "GET" });
		await controller.switchServer(idB);
		pending.resolve(makeResponse(["better-auth.session_token=tokA2; Path=/"]));

		const response = await request;
		expect(response.status).toBe(200);
		expect(controller.getCookieHeader()).toBeUndefined();

		await controller.switchServer(idA);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tokA2");
	});

	test("a deferred response without a switch still captures the rotation", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://a:1");
		const pending = deferredResponse();
		const fetcher: Fetcher = () => pending.promise;
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		const request = fetchWithSession("http://a:1/v1/me", { method: "GET" });
		pending.resolve(makeResponse(["better-auth.session_token=tok2; Path=/"]));

		const response = await request;
		expect(response.status).toBe(200);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok2");
	});

	test("a failed cookie write still returns the successful response", async () => {
		class FailingStore extends InMemoryPersistentStore {
			failWrites = false;
			override set(key: string, value: string): Promise<void> {
				if (this.failWrites) return Promise.reject(new Error("secure store locked"));
				return super.set(key, value);
			}
		}

		const store = new FailingStore();
		const controller = new SessionController(store);
		await controller.addServer("http://a:1");
		store.failWrites = true;
		const fetcher: Fetcher = () => Promise.resolve(makeResponse(["better-auth.session_token=tok2; Path=/"]));
		const fetchWithSession = createSessionFetcher({ controller, fetcher });

		const response = await fetchWithSession("http://a:1/v1/me", { method: "GET" });
		expect(response.status).toBe(200);
		expect(controller.getCookieHeader()).toBe("better-auth.session_token=tok2");
	});

	test("a throwing listener does not block other listeners or the response", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://a:1");
		let notifications = 0;
		controller.subscribe(() => {
			throw new Error("listener boom");
		});
		controller.subscribe(() => {
			notifications++;
		});
		const fetcher: Fetcher = () => Promise.resolve(makeResponse(["current_profile_id=p9; Path=/"]));
		const fetchWithSession = createSessionFetcher({ controller, fetcher });

		const response = await fetchWithSession("http://a:1/v1/me", { method: "GET" });
		expect(response.status).toBe(200);
		expect(notifications).toBeGreaterThan(0);
		expect(controller.getCookieHeader()).toBe("current_profile_id=p9");
	});

	test("the default fetcher resolves globalThis.fetch at call time, not at creation", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		const fetchWithSession = createSessionFetcher({ controller });
		const originalFetch = globalThis.fetch;
		const seen: string[] = [];
		globalThis.fetch = Object.assign(
			(input: RequestInfo | URL) => {
				if (typeof input === "string") seen.push(input);
				else if (input instanceof URL) seen.push(input.href);
				else seen.push(input.url);
				return Promise.resolve(makeResponse([]));
			},
			{ preconnect: () => undefined },
		);
		try {
			await fetchWithSession("http://server:3030/v1/me", { method: "GET" });
		} finally {
			globalThis.fetch = originalFetch;
		}
		expect(seen).toEqual(["http://server:3030/v1/me"]);
	});

	test("refuses cleartext HTTP to a non-local host without calling the fetcher", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("https://media.example.com");
		let calls = 0;
		const fetcher: Fetcher = () => {
			calls += 1;
			return Promise.resolve(makeResponse([]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await expect(fetchWithSession("http://media.example.com/v1/me", { method: "GET" })).rejects.toThrow("cleartext HTTP");
		expect(calls).toBe(0);
	});

	test("refuses the request without calling the fetcher when the captured identity is no longer current", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		let calls = 0;
		const fetcher: Fetcher = () => {
			calls += 1;
			return Promise.resolve(makeResponse([]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher, isCurrent: () => false });
		await expect(fetchWithSession("http://server:3030/v1/me", { method: "GET" })).rejects.toThrow("no longer current");
		expect(calls).toBe(0);
	});

	test("keeps caller headers", async () => {
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		let seen: RequestInit | undefined;
		const fetcher: Fetcher = (_url, options) => {
			seen = options;
			return Promise.resolve(makeResponse([]));
		};
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://server:3030/v1/x", { method: "POST", headers: { "Idempotency-Key": "abc" } });
		const headers = new Headers(seen?.headers);
		expect(headers.get("Idempotency-Key")).toBe("abc");
	});
});
