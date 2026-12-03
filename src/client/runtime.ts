import type { ReelVaultClient } from "@reelvault/sdk/client";
import { createReelVaultClient } from "./create-client";
import { SecureStorePersistentStore } from "./secure-session-store";
import { SessionController } from "./session-controller";
import { createSessionFetcher } from "./session-fetch";

const secureStore = new SecureStorePersistentStore();

export const sessionController = new SessionController(secureStore);
const sessionFetcher = createSessionFetcher({ controller: sessionController });

let unauthorizedHandler: (() => void) | undefined;

const getServerUrl = (): string => sessionController.serverUrl ?? "";

export const reelvault = createReelVaultClient({
	fetcher: sessionFetcher,
	getServerUrl,
	credentials: "omit",
	onUnauthorized: () => unauthorizedHandler?.(),
});

export function setUnauthorizedHandler(handler: (() => void) | undefined): void {
	unauthorizedHandler = handler;
}

export function createProbeClient(serverUrl: string): ReelVaultClient {
	return createReelVaultClient({ fetcher: sessionFetcher, getServerUrl: () => serverUrl, credentials: "omit" });
}
