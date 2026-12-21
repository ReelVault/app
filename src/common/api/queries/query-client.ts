import { ReelVaultError, ReelVaultValidationError } from "@reelvault/sdk/client";
import { onlineManager, QueryClient } from "@tanstack/react-query";

import { ANONYMOUS_QUERY_IDENTITY, identityKey, normalizeIdentity, type QueryIdentity } from "../identity";

const MAX_IDENTITY_CLIENTS = 3;

/**
 * Offline queries still attempt their first request, so a dead connection settles into an
 * error state instead of a paused query that screens read as empty or loading forever.
 * Retrying while offline would pause the retry chain, so skip it until the link is back.
 * Settled HTTP verdicts (401/403/404/409/422, ...) are not retried; only SDK-retryable
 * server answers and transport failures get the single retry.
 */
export function retryQueryWhileOnline(failureCount: number, error?: unknown): boolean {
	if (!onlineManager.isOnline()) return false;
	if (failureCount >= 1) return false;
	if (error === undefined) return true;
	if (error instanceof ReelVaultError) return error.retryable;
	if (error instanceof ReelVaultValidationError) return false;
	return true;
}

function createIdentityQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: {
				staleTime: 30_000,
				gcTime: 5 * 60_000,
				retry: retryQueryWhileOnline,
				refetchOnWindowFocus: false,
				networkMode: "offlineFirst",
			},
			mutations: {
				networkMode: "offlineFirst",
			},
		},
	});
}

interface RegistryEntry {
	identity: QueryIdentity;
	client: QueryClient;
}

/**
 * One QueryClient per identity, kept in a small LRU so switching back to a
 * recently used server/profile reuses its cache instead of a cold start.
 * Evicting or dropping an entry clears only that identity's client.
 */
class IdentityQueryClientRegistry {
	private readonly clients = new Map<string, RegistryEntry>();
	private readonly maxClients: number;
	private current: string;

	constructor(maxClients: number = MAX_IDENTITY_CLIENTS) {
		this.maxClients = Math.max(1, maxClients);
		this.current = identityKey(ANONYMOUS_QUERY_IDENTITY);
		this.clients.set(this.current, { identity: ANONYMOUS_QUERY_IDENTITY, client: createIdentityQueryClient() });
	}

	currentClient(): QueryClient {
		return this.entryFor(this.current).client;
	}

	get(identity: { serverId?: string | undefined; profileId?: string | undefined }): QueryClient {
		return this.entryFor(identityKey(identity), normalizeIdentity(identity)).client;
	}

	activate(identity: { serverId?: string | undefined; profileId?: string | undefined }): QueryClient {
		const entry = this.entryFor(identityKey(identity), normalizeIdentity(identity));
		this.current = identityKey(entry.identity);
		return entry.client;
	}

	drop(identity: { serverId?: string | undefined; profileId?: string | undefined }): void {
		const key = identityKey(identity);
		const entry = this.clients.get(key);
		if (entry === undefined) return;
		this.clients.delete(key);
		entry.client.clear();
		if (this.current === key) {
			this.current = identityKey(ANONYMOUS_QUERY_IDENTITY);
			this.entryFor(this.current, ANONYMOUS_QUERY_IDENTITY);
		}
	}

	dropServer(serverId: string): void {
		const matching: QueryIdentity[] = [];
		for (const entry of this.clients.values()) {
			if (entry.identity.serverId === serverId) matching.push(entry.identity);
		}
		for (const identity of matching) this.drop(identity);
	}

	clear(): void {
		for (const entry of this.clients.values()) entry.client.clear();
		this.clients.clear();
		this.current = identityKey(ANONYMOUS_QUERY_IDENTITY);
		this.clients.set(this.current, { identity: ANONYMOUS_QUERY_IDENTITY, client: createIdentityQueryClient() });
	}

	private entryFor(key: string, identity: QueryIdentity = ANONYMOUS_QUERY_IDENTITY): RegistryEntry {
		const existing = this.clients.get(key);
		if (existing !== undefined) {
			this.clients.delete(key);
			this.clients.set(key, existing);
			return existing;
		}
		const entry: RegistryEntry = { identity, client: createIdentityQueryClient() };
		this.clients.set(key, entry);
		this.evictOverflow();
		return entry;
	}

	private evictOverflow(): void {
		while (this.clients.size > this.maxClients) {
			let evicted = false;
			for (const [key, entry] of this.clients) {
				if (key === this.current) continue;
				this.clients.delete(key);
				entry.client.clear();
				evicted = true;
				break;
			}
			if (!evicted) break;
		}
	}
}

export const queryClientRegistry = new IdentityQueryClientRegistry();

export function activateQueryIdentity(identity: { serverId?: string | undefined; profileId?: string | undefined }): QueryClient {
	return queryClientRegistry.activate(identity);
}

export function getQueryClientForIdentity(identity: { serverId?: string | undefined; profileId?: string | undefined }): QueryClient {
	return queryClientRegistry.get(identity);
}

export function currentQueryClient(): QueryClient {
	return queryClientRegistry.currentClient();
}

export function dropQueryIdentity(identity: { serverId?: string | undefined; profileId?: string | undefined }): void {
	queryClientRegistry.drop(identity);
}

export function dropQueryServer(serverId: string): void {
	queryClientRegistry.dropServer(serverId);
}

/**
 * The imperative surface existing call sites import. Each call resolves the
 * QueryClient of the identity active at call time, so a key built for an
 * identity always lands in that identity's cache.
 */
export const queryClient: QueryClient = new Proxy(queryClientRegistry.currentClient(), {
	get(_target, property) {
		const client = queryClientRegistry.currentClient();
		const value: unknown = Reflect.get(client, property, client);
		if (typeof value !== "function") return value;
		const forwarded = (...args: unknown[]): unknown => Reflect.apply(value, client, args);
		return forwarded;
	},
	has(_target, property) {
		return Reflect.has(queryClientRegistry.currentClient(), property);
	},
	ownKeys() {
		return Reflect.ownKeys(queryClientRegistry.currentClient());
	},
	getOwnPropertyDescriptor(_target, property) {
		return Reflect.getOwnPropertyDescriptor(queryClientRegistry.currentClient(), property);
	},
});
