import { noop } from "@/common/lib/noop";
import { normalizeServerUrl } from "@/common/lib/server-url";
import {
	buildCookieHeader,
	type CookieJar,
	cookieJarsEqual,
	deserializeJar,
	mergeParsedSetCookie,
	parseSetCookie,
	serializeJar,
} from "./cookie-jar";
import type { PersistentStore } from "./persistent-store";

const SERVERS_KEY = "servers.v2";
const LEGACY_SESSION_KEY = "reelvault.session.v1";
const SESSION_COOKIE_PLAIN = "better-auth.session_token";
const SESSION_COOKIE_SECURE = "__Secure-better-auth.session_token";
const SESSION_COOKIE_SUFFIX = "better-auth.session_token";
const PROFILE_COOKIE = "current_profile_id";
const UNLOCK_COOKIE = "profile_unlock";

export interface StoredServer {
	id: string;
	serverUrl: string;
	userLabel: string | undefined;
	cookieJar: Record<string, string>;
	lastUsedAt: string;
}

export interface ServerSummary {
	id: string;
	serverUrl: string;
	userLabel: string | undefined;
	lastUsedAt: string;
}

interface StoredServers {
	servers: StoredServer[];
	activeId: string | undefined;
}

function isStoredServers(value: unknown): value is StoredServers {
	if (typeof value !== "object" || value === null) return false;
	if (!("servers" in value)) return false;
	const servers: unknown = value.servers;
	if (!Array.isArray(servers)) return false;
	if (!("activeId" in value)) return false;
	for (const entry of servers) {
		if (!isStoredServer(entry)) return false;
	}
	return true;
}

function isStoredServer(value: unknown): value is StoredServer {
	if (typeof value !== "object" || value === null) return false;
	if (!("id" in value && "serverUrl" in value)) return false;
	if (typeof value.id !== "string" || typeof value.serverUrl !== "string") return false;
	return true;
}

function originOf(url: string): string | undefined {
	try {
		return new URL(url).origin;
	} catch {
		return undefined;
	}
}

export class SessionController {
	private current: StoredServer | undefined;
	private jar: CookieJar;
	private servers: StoredServer[];
	private activeId: string | undefined;
	private cachedOrigin: string | undefined;
	private cachedCookieHeader: string | undefined;
	private originCacheValid = false;
	private cookieHeaderCacheValid = false;
	private readonly store: PersistentStore;
	private readonly listeners = new Set<() => void>();
	private persistTail: Promise<void> = Promise.resolve();

	constructor(store: PersistentStore) {
		this.store = store;
		this.jar = new Map();
		this.servers = [];
		this.activeId = undefined;
	}

	subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};

	private invalidateOriginAndCookieHeader(): void {
		this.cachedOrigin = undefined;
		this.cachedCookieHeader = undefined;
		this.originCacheValid = false;
		this.cookieHeaderCacheValid = false;
	}

	async hydrate(): Promise<void> {
		const raw = await this.store.get(SERVERS_KEY);
		if (raw !== undefined) {
			try {
				const parsed: unknown = JSON.parse(raw);
				if (isStoredServers(parsed)) {
					this.servers = parsed.servers;
					this.activeId = parsed.activeId;
				}
			} catch {
				this.servers = [];
			}
		} else {
			await this.migrateLegacySession();
		}
		const active = this.servers.find((server) => server.id === this.activeId) ?? this.servers.at(0);
		if (active === undefined) {
			this.current = undefined;
			this.jar = new Map();
			this.activeId = undefined;
			this.invalidateOriginAndCookieHeader();
			return;
		}
		this.current = active;
		this.activeId = active.id;
		this.jar = deserializeJar(active.cookieJar);
		this.invalidateOriginAndCookieHeader();
	}

	private async migrateLegacySession(): Promise<void> {
		const legacyRaw = await this.store.get(LEGACY_SESSION_KEY);
		if (legacyRaw === undefined) return;
		try {
			const legacy: unknown = JSON.parse(legacyRaw);
			if (typeof legacy === "object" && legacy !== null && "serverUrl" in legacy && "cookieJar" in legacy) {
				const legacyUrl: unknown = legacy.serverUrl;
				const legacyJar: unknown = legacy.cookieJar;
				if (typeof legacyUrl === "string" && typeof legacyJar === "object" && legacyJar !== null) {
					const jarRecord: Record<string, string> = {};
					for (const [name, value] of Object.entries(legacyJar)) {
						if (typeof value === "string") jarRecord[name] = value;
					}
					this.servers = [
						{
							id: originOf(legacyUrl) ?? legacyUrl,
							serverUrl: legacyUrl,
							userLabel: undefined,
							cookieJar: jarRecord,
							lastUsedAt: new Date().toISOString(),
						},
					];
					this.activeId = this.servers[0].id;
					await this.persist();
				}
			}
		} catch {
			return;
		}
		await this.store.remove(LEGACY_SESSION_KEY);
	}

	listServers(): ServerSummary[] {
		return this.servers
			.map(({ id, serverUrl, userLabel, lastUsedAt }) => ({ id, serverUrl, userLabel, lastUsedAt }))
			.sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
	}

	activeServer(): ServerSummary | undefined {
		return this.servers.find((server) => server.id === this.activeId);
	}

	get snapshot(): { serverUrl: string; cookieJar: Record<string, string> } | undefined {
		if (!this.current) return undefined;
		return { serverUrl: this.current.serverUrl, cookieJar: serializeJar(this.jar) };
	}

	get serverUrl(): string | undefined {
		return this.current?.serverUrl;
	}

	get currentProfileId(): string | undefined {
		return this.jar.get(PROFILE_COOKIE);
	}

	getCookieHeader(): string | undefined {
		if (!this.cookieHeaderCacheValid) {
			this.cachedCookieHeader = buildCookieHeader(this.jar);
			this.cookieHeaderCacheValid = true;
		}
		return this.cachedCookieHeader;
	}

	private activeOrigin(): string | undefined {
		if (!this.originCacheValid) {
			this.cachedOrigin = this.current ? originOf(this.current.serverUrl) : undefined;
			this.originCacheValid = true;
		}
		return this.cachedOrigin;
	}

	isSameOrigin(url: string): boolean {
		const baseOrigin = this.activeOrigin();
		if (baseOrigin === undefined) return false;
		return originOf(url) === baseOrigin;
	}

	async addServer(rawUrl: string): Promise<string | undefined> {
		const serverUrl = normalizeServerUrl(rawUrl);
		if (serverUrl === undefined) return undefined;
		const id = originOf(serverUrl) ?? serverUrl;
		const existing = this.servers.find((server) => server.id === id);
		if (existing) {
			existing.lastUsedAt = new Date().toISOString();
			this.current = existing;
			this.jar = deserializeJar(existing.cookieJar);
			this.activeId = id;
			this.invalidateOriginAndCookieHeader();
			await this.persist();
			return id;
		}
		const entry: StoredServer = { id, serverUrl, userLabel: undefined, cookieJar: {}, lastUsedAt: new Date().toISOString() };
		this.servers.push(entry);
		this.current = entry;
		this.jar = new Map();
		this.activeId = id;
		this.invalidateOriginAndCookieHeader();
		await this.persist();
		return id;
	}

	async switchServer(id: string): Promise<boolean> {
		const target = this.servers.find((server) => server.id === id);
		if (target === undefined) return false;
		target.lastUsedAt = new Date().toISOString();
		this.current = target;
		this.activeId = id;
		this.jar = deserializeJar(target.cookieJar);
		this.invalidateOriginAndCookieHeader();
		await this.persist();
		return true;
	}

	async removeServer(id: string): Promise<void> {
		this.servers = this.servers.filter((server) => server.id !== id);
		if (this.activeId === id) {
			this.activeId = this.servers[0]?.id;
			const active = this.servers.find((server) => server.id === this.activeId);
			this.current = active;
			this.jar = active !== undefined ? deserializeJar(active.cookieJar) : new Map();
			this.invalidateOriginAndCookieHeader();
		}
		await this.persist();
	}

	async setSessionToken(token: string): Promise<void> {
		if (!this.current) return;
		this.jar.set(SESSION_COOKIE_PLAIN, token);
		this.jar.set(SESSION_COOKIE_SECURE, token);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrent();
	}

	async ensureSessionToken(fallbackToken: string): Promise<void> {
		if (!this.current) return;
		for (const name of this.jar.keys()) {
			if (name.endsWith(SESSION_COOKIE_SUFFIX)) return;
		}
		this.jar.set(SESSION_COOKIE_PLAIN, fallbackToken);
		this.jar.set(SESSION_COOKIE_SECURE, fallbackToken);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrent();
	}

	async setProfile(profileId: string, unlockToken?: string): Promise<void> {
		if (!this.current) return;
		this.jar.set(PROFILE_COOKIE, profileId);
		if (unlockToken !== undefined) this.jar.set(UNLOCK_COOKIE, unlockToken);
		else this.jar.delete(UNLOCK_COOKIE);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrent();
	}

	async setUserLabel(userLabel: string): Promise<void> {
		if (!this.current) return;
		this.current.userLabel = userLabel;
		await this.persistCurrent();
	}

	async applySetCookie(header: string): Promise<boolean> {
		return (await this.applySetCookies([header])) > 0;
	}

	/**
	 * Applies every Set-Cookie header of one response and persists the jar once.
	 * A media response can rotate several cookies; writing the secure store per
	 * cookie multiplied the keychain/keystore round-trips by the cookie count.
	 * Repeated identical cookies (the common re-sent session token) write nothing.
	 */
	async applySetCookies(headers: readonly string[], options?: { fromServerId?: string }): Promise<number> {
		const target = options?.fromServerId === undefined ? this.current : this.servers.find((server) => server.id === options.fromServerId);
		if (target === undefined) return 0;
		const isActive = this.current !== undefined && target.id === this.current.id;
		const baseJar = isActive ? this.jar : deserializeJar(target.cookieJar);
		const parsedCookies = headers.flatMap((header) => {
			const parsed = parseSetCookie(header);
			return parsed === undefined ? [] : [parsed];
		});
		let next = baseJar;
		for (const parsed of parsedCookies) next = mergeParsedSetCookie(next, parsed);
		const applied = parsedCookies.length;
		if (applied === 0 || cookieJarsEqual(baseJar, next)) return applied;
		if (isActive) {
			this.jar = next;
			this.invalidateOriginAndCookieHeader();
			await this.persistCurrent();
		} else {
			target.cookieJar = serializeJar(next);
			await this.persist();
		}
		return applied;
	}

	async clearSession(): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = {};
		this.jar = new Map();
		this.invalidateOriginAndCookieHeader();
		await this.persist();
	}

	private async persistCurrent(): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = serializeJar(this.jar);
		await this.persist();
	}

	private notifyListeners(): void {
		for (const listener of this.listeners) {
			try {
				listener();
			} catch (error: unknown) {
				console.warn("Session controller listener failed", error);
			}
		}
	}

	/**
	 * Writes are serialized on a promise chain and the snapshot is built when a write runs,
	 * so parallel rotations cannot land an older snapshot on disk after a newer one.
	 */
	private persist(): Promise<void> {
		const write = (async (): Promise<void> => {
			await this.persistTail;
			this.current = this.servers.find((server) => server.id === this.activeId);
			if (this.current) this.jar = deserializeJar(this.current.cookieJar);
			this.invalidateOriginAndCookieHeader();
			const payload: StoredServers = { servers: this.servers, activeId: this.activeId };
			try {
				await this.store.set(SERVERS_KEY, JSON.stringify(payload));
			} finally {
				this.notifyListeners();
			}
		})();
		this.persistTail = (async (): Promise<void> => {
			try {
				await write;
			} catch {
				noop();
			}
		})();
		return write;
	}
}
