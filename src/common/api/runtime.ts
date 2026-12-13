import type { ReelVaultClient } from "@reelvault/sdk/client";
import { createReelVaultClient } from "./create-client";
import { SecureStorePersistentStore } from "./secure-session-store";
import { SessionController } from "./session-controller";
import { createSessionFetcher } from "./session-fetch";

const secureStore = new SecureStorePersistentStore();

export const sessionController = new SessionController(secureStore);
const sessionFetcher = createSessionFetcher({ controller: sessionController });

let unauthorizedHandler: ((requestUrl: string) => void) | undefined;

const getServerUrl = (): string => sessionController.serverUrl ?? "";

export const reelvault = createReelVaultClient({
	fetcher: sessionFetcher,
	getServerUrl,
	credentials: "omit",
	timeout: 15_000,
	maxRetries: 1,
	onUnauthorized: (requestUrl) => unauthorizedHandler?.(requestUrl),
});

/** Boot probe: the first `me` read gets a shorter ceiling so an unreachable server shows its screen sooner. */
export const bootClient = createReelVaultClient({
	fetcher: sessionFetcher,
	getServerUrl,
	credentials: "omit",
	timeout: 8_000,
	maxRetries: 1,
	onUnauthorized: (requestUrl) => unauthorizedHandler?.(requestUrl),
});

export function setUnauthorizedHandler(handler: ((requestUrl: string) => void) | undefined): void {
	unauthorizedHandler = handler;
}

const PROBE_TIMEOUT_MS = 8_000;

export function createProbeClient(serverUrl: string): ReelVaultClient {
	return createReelVaultClient({
		fetcher: sessionFetcher,
		getServerUrl: () => serverUrl,
		credentials: "omit",
		timeout: PROBE_TIMEOUT_MS,
		enableRetry: false,
	});
}
