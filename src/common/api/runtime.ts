import type { ReelVaultClient } from "@reelvault/sdk/client";

import { createReelVaultClient } from "./create-client";
import { SecureStorePersistentStore } from "./secure-session-store";
import { SessionController } from "./session-controller";
import { createSessionFetcher } from "./session-fetch";

const secureStore = new SecureStorePersistentStore();

export const sessionController = new SessionController(secureStore);
const sessionFetcher = createSessionFetcher({ controller: sessionController });

let unauthorizedHandler: ((requestUrl: string) => void) | undefined;

const onUnauthorized = (requestUrl: string): void => unauthorizedHandler?.(requestUrl);

type ClientVariant = "standard" | "boot";

interface IdentityClients {
	serverUrl: string;
	profileId: string | undefined;
	standard: ReelVaultClient;
	boot: ReelVaultClient;
}

const clientsByServerId = new Map<string, IdentityClients>();

function createIdentityClients(serverId: string, serverUrl: string, profileId: string | undefined): IdentityClients {
	const isCurrent = (): boolean => sessionController.profileIdForServer(serverId) === profileId;
	const fetcher = createSessionFetcher({ controller: sessionController, serverId, isCurrent });
	return {
		serverUrl,
		profileId,
		standard: createReelVaultClient({
			fetcher,
			getServerUrl: serverUrl,
			credentials: "omit",
			timeout: 15_000,
			maxRetries: 1,
			onUnauthorized,
		}),
		// Boot probe: the boot `/me` read gets an 8 s per-attempt timeout with one retry
		// (standard is 15 s) so an unreachable server fails sooner; the caller's signal can abort it.
		boot: createReelVaultClient({
			fetcher,
			getServerUrl: serverUrl,
			credentials: "omit",
			timeout: 8_000,
			maxRetries: 1,
			onUnauthorized,
		}),
	};
}

/**
 * The SDK client bound to one server and profile: the base URL and profile
 * mirror are frozen at creation, the fetcher reads only that server's cookie
 * jar, and retries are refused once the server's active profile moved on, so
 * a request captured under one identity can never be resent under another.
 */
export function clientForServerId(serverId: string): ReelVaultClient | undefined {
	const serverUrl = sessionController.serverUrlForId(serverId);
	if (serverUrl === undefined) return undefined;
	const profileId = sessionController.profileIdForServer(serverId);
	const cached = clientsByServerId.get(serverId);
	if (cached?.serverUrl === serverUrl && cached.profileId === profileId) return cached.standard;
	const created = createIdentityClients(serverId, serverUrl, profileId);
	clientsByServerId.set(serverId, created);
	return created.standard;
}

function bootClientForServerId(serverId: string): ReelVaultClient | undefined {
	const standard = clientForServerId(serverId);
	if (standard === undefined) return undefined;
	const entry = clientsByServerId.get(serverId);
	return entry === undefined ? standard : entry.boot;
}

export function dropServerClient(serverId: string): void {
	clientsByServerId.delete(serverId);
}

/**
 * A one-shot client for outbox replay: bound to the owner's server like the cached
 * clients, but its fetcher refuses every attempt — first send and SDK retries alike —
 * once `isCurrent` reports the captured identity is no longer active.
 */
export function createOutboxClient(serverId: string, serverUrl: string, isCurrent: () => boolean): ReelVaultClient {
	return createReelVaultClient({
		fetcher: createSessionFetcher({ controller: sessionController, serverId, isCurrent }),
		getServerUrl: serverUrl,
		credentials: "omit",
		timeout: 15_000,
		maxRetries: 1,
		onUnauthorized,
	});
}

// Only reachable before any server is configured, when no query is enabled.
const fallbackClients: IdentityClients = {
	serverUrl: "",
	profileId: undefined,
	standard: createReelVaultClient({
		fetcher: sessionFetcher,
		getServerUrl: () => sessionController.serverUrl ?? "",
		credentials: "omit",
		timeout: 15_000,
		maxRetries: 1,
		onUnauthorized,
	}),
	boot: createReelVaultClient({
		fetcher: sessionFetcher,
		getServerUrl: () => sessionController.serverUrl ?? "",
		credentials: "omit",
		timeout: 8_000,
		maxRetries: 1,
		onUnauthorized,
	}),
};

function resolveIdentityClient(variant: ClientVariant): ReelVaultClient {
	const serverId = sessionController.activeServer()?.id;
	if (serverId === undefined) return variant === "boot" ? fallbackClients.boot : fallbackClients.standard;
	const client = clientForServerId(serverId);
	if (client === undefined) return variant === "boot" ? fallbackClients.boot : fallbackClients.standard;
	return variant === "boot" ? (bootClientForServerId(serverId) ?? client) : client;
}

/**
 * Resolves the per-identity client when a resource is touched, so the
 * long-lived `reelvault`/`bootClient` imports keep working while every call
 * is stamped with the identity active at call time.
 */
function identityClientProxy(variant: ClientVariant): ReelVaultClient {
	const target = variant === "boot" ? fallbackClients.boot : fallbackClients.standard;
	return new Proxy(target, {
		get(_target, property) {
			const client = resolveIdentityClient(variant);
			const value: unknown = Reflect.get(client, property, client);
			if (typeof value !== "function") return value;
			const forwarded = (...args: unknown[]): unknown => Reflect.apply(value, client, args);
			return forwarded;
		},
		has(_target, property) {
			return Reflect.has(resolveIdentityClient(variant), property);
		},
		ownKeys() {
			return Reflect.ownKeys(resolveIdentityClient(variant));
		},
		getOwnPropertyDescriptor(_target, property) {
			return Reflect.getOwnPropertyDescriptor(resolveIdentityClient(variant), property);
		},
	});
}

export const reelvault: ReelVaultClient = identityClientProxy("standard");

export const bootClient: ReelVaultClient = identityClientProxy("boot");

export function setUnauthorizedHandler(handler: ((requestUrl: string) => void) | undefined): void {
	unauthorizedHandler = handler;
}

/** Startup/connect probes use an 8 s per-attempt timeout (vs the standard 15 s); contract checks disable retries. */
const PROBE_TIMEOUT_MS = 8_000;

export function createProbeClient(serverUrl: string): ReelVaultClient {
	return createReelVaultClient({
		fetcher: sessionFetcher,
		getServerUrl: serverUrl,
		credentials: "omit",
		timeout: PROBE_TIMEOUT_MS,
		enableRetry: false,
	});
}
