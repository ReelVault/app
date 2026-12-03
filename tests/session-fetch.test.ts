import { describe, expect, test } from "bun:test";
import { InMemoryPersistentStore } from "@/client/persistent-store";
import { SessionController } from "@/client/session-controller";
import type { Fetcher } from "@/client/session-fetch";
import { createSessionFetcher } from "@/client/session-fetch";

function makeResponse(setCookies: string[]): Response {
	const headers = new Headers();
	for (const cookie of setCookies) headers.append("set-cookie", cookie);
	return new Response(null, { status: 200, headers });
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
		const controller = new SessionController(new InMemoryPersistentStore());
		await controller.addServer("http://server:3030");
		const fetcher: Fetcher = () => Promise.resolve(makeResponse(["current_profile_id=p9; Path=/"]));
		const fetchWithSession = createSessionFetcher({ controller, fetcher });
		await fetchWithSession("http://server:3030/v1/profiles/switch", { method: "POST" });
		expect(controller.getCookieHeader()).toBe("current_profile_id=p9");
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
