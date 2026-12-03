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
		const headers = new Headers(init.headers);
		if (options.controller.isSameOrigin(url)) {
			const cookie = options.controller.getCookieHeader();
			if (cookie) headers.set("Cookie", cookie);
		}
		headers.set("x-client-shell", "native");
		const response = await fetcher(url, { ...init, headers });
		if (options.controller.isSameOrigin(url)) {
			await extractSetCookies(response.headers).reduce<Promise<unknown>>(
				(previous, header) => previous.then(() => options.controller.applySetCookie(header)),
				Promise.resolve(),
			);
		}
		return response;
	};
}
