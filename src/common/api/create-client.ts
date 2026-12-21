import { ReelVaultClient } from "@reelvault/sdk/client";
import { ERROR_CODES } from "@reelvault/sdk/common";

import type { Fetcher } from "./session-fetch";

export interface CreateClientOptions {
	fetcher: Fetcher;
	/** Fixed per-identity URL, or a getter for the pre-session fallback client. */
	getServerUrl: string | (() => string);
	credentials: RequestCredentials;
	onUnauthorized?: ((requestUrl: string) => void) | undefined;
	timeout?: number | undefined;
	maxRetries?: number | undefined;
	enableRetry?: boolean | undefined;
}

export function createReelVaultClient(options: CreateClientOptions): ReelVaultClient {
	return new ReelVaultClient({
		baseUrl: options.getServerUrl,
		fetcher: options.fetcher,
		headers: { "x-client-shell": "native" },
		credentials: options.credentials,
		timeout: options.timeout,
		maxRetries: options.maxRetries,
		enableRetry: options.enableRetry,
		responseInterceptors: [
			async (response) => {
				const isAuthPath = response.url.includes("/v1/auth/");
				if (response.status === 401 && !isAuthPath && options.onUnauthorized) {
					let isProfileRequired = false;
					try {
						const problem: unknown = await response.clone().json();
						isProfileRequired =
							typeof problem === "object" && problem !== null && "code" in problem && problem.code === ERROR_CODES.authProfileRequired;
					} catch {
						isProfileRequired = false;
					}
					if (!isProfileRequired) options.onUnauthorized(response.url);
				}
				return response;
			},
		],
	});
}
