import { isInsecureHttpUrl } from "@/common/lib/server-url";

import { extractSetCookies } from "./cookie-jar";
import type { SessionController } from "./session-controller";

export type Fetcher = (url: string, options: RequestInit) => Promise<Response>;

export interface SessionFetcherOptions {
	controller: SessionController;
	fetcher?: Fetcher | undefined;
	/** Bind every request to this server's jar and origin instead of whichever server is active at call time. */
	serverId?: string | undefined;
	/**
	 * Refuses the request when it returns false. Checked before every attempt, SDK retries
	 * included, so a request captured under one identity cannot be resent under another.
	 */
	isCurrent?: (() => boolean) | undefined;
}

export function createSessionFetcher(options: SessionFetcherOptions): Fetcher {
	// Resolve the global fetch at call time, not creation time: the runtime
	// singleton is created at module init, so binding there would freeze
	// whichever fetch was installed by the first importing test file.
	const fetcher: Fetcher = options.fetcher ?? ((url, init) => globalThis.fetch(url, init));
	const boundServerId = options.serverId;
	return async (url, init) => {
		if (options.isCurrent !== undefined && !options.isCurrent()) {
			throw new Error("Refusing a request captured under a session identity that is no longer current");
		}
		if (isInsecureHttpUrl(url)) {
			throw new Error("Refusing to send a request over cleartext HTTP to a non-local server");
		}
		const sameOrigin =
			boundServerId === undefined ? options.controller.isSameOrigin(url) : options.controller.isSameOriginForServer(url, boundServerId);
		const fromServerId = boundServerId ?? (sameOrigin ? options.controller.activeServer()?.id : undefined);
		const headers = new Headers(init.headers);
		if (sameOrigin) {
			const cookie =
				boundServerId === undefined ? options.controller.getCookieHeader() : options.controller.cookieHeaderForServer(boundServerId);
			if (cookie) headers.set("Cookie", cookie);
			// Revalidate every read by ETag, so a write is visible at once and an unchanged body costs only a 304.
			// React Native has no `cache` fetch option; this header is what the web client's `cache: "no-cache"`
			// sends. It also covers servers that still answer private reads with a max-age.
			if ((init.method ?? "GET") === "GET" && !headers.has("Cache-Control")) headers.set("Cache-Control", "max-age=0");
		}
		headers.set("x-client-shell", "native");
		const response = await fetcher(url, { ...init, headers });
		if (sameOrigin) {
			try {
				await options.controller.applySetCookies(extractSetCookies(response.headers), { fromServerId });
			} catch (error: unknown) {
				// A failed cookie write must not turn a successful response into a failed request; the in-memory jar keeps the rotation.
				console.warn("Failed to persist session cookies", error);
			}
		}
		return response;
	};
}
