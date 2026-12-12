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
		const headers = new Headers(init.headers);
		if (sameOrigin) {
			const cookie = options.controller.getCookieHeader();
			if (cookie) headers.set("Cookie", cookie);
		}
		headers.set("x-client-shell", "native");
		const response = await fetcher(url, { ...init, headers });
		if (sameOrigin) {
			await options.controller.applySetCookies(extractSetCookies(response.headers));
		}
		return response;
	};
}
