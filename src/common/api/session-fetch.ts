import { extractSetCookies } from "./cookie-jar";
import type { SessionController } from "./session-controller";

export type Fetcher = (url: string, options: RequestInit) => Promise<Response>;

export interface SessionFetcherOptions {
	controller: SessionController;
	fetcher?: Fetcher | undefined;
}

export function createSessionFetcher(options: SessionFetcherOptions): Fetcher {
	const fetcher = options.fetcher ?? fetch.bind(globalThis);
	return async (url, init) => {
		const sameOrigin = options.controller.isSameOrigin(url);
		const fromServerId = sameOrigin ? options.controller.activeServer()?.id : undefined;
		const headers = new Headers(init.headers);
		if (sameOrigin) {
			const cookie = options.controller.getCookieHeader();
			if (cookie) headers.set("Cookie", cookie);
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
