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
import { SERVER_JAR_VERSION, SERVERS_INDEX_VERSION, STORAGE_KEYS, serverJarKey } from "./storage-keys";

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

interface ServersIndexData {
	version: number;
	activeId: string | undefined;
	servers: ServerSummary[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(raw: string | undefined): unknown {
	if (raw === undefined) return undefined;
	try {
		return JSON.parse(raw);
	} catch {
		return undefined;
	}
}

/**
 * Strict per-entry validation for a server summary: one malformed entry is
 * dropped, the rest survive. Optional fields may be absent (older shapes
 * dropped `undefined` in JSON) but a present field of the wrong type
 * invalidates the entry instead of silently discarding its session.
 */
function parseServerSummary(value: unknown): ServerSummary | undefined {
	if (!isRecord(value)) return undefined;
	const { id, serverUrl, userLabel, lastUsedAt } = value;
	if (typeof id !== "string" || id.length === 0) return undefined;
	if (typeof serverUrl !== "string" || serverUrl.length === 0) return undefined;
	if (userLabel !== undefined && typeof userLabel !== "string") return undefined;
	if (lastUsedAt !== undefined && typeof lastUsedAt !== "string") return undefined;
	return {
		id,
		serverUrl,
		userLabel: typeof userLabel === "string" ? userLabel : undefined,
		lastUsedAt: typeof lastUsedAt === "string" ? lastUsedAt : "",
	};
}

function parseServerSummaries(value: unknown): ServerSummary[] {
	if (!Array.isArray(value)) return [];
	const seen = new Set<string>();
	const servers: ServerSummary[] = [];
	for (const entry of value) {
		const summary = parseServerSummary(entry);
		if (summary === undefined || seen.has(summary.id)) continue;
		seen.add(summary.id);
		servers.push(summary);
	}
	return servers;
}

function parseActiveId(value: unknown, servers: readonly ServerSummary[]): string | undefined {
	if (typeof value !== "string") return undefined;
	return servers.some((server) => server.id === value) ? value : undefined;
}

/**
 * Index migrate chain: v0 (unversioned) and v1 carry the same fields; a
 * newer or wrongly-typed version is uninterpretable and the caller falls
 * back to the legacy blob instead of trusting it.
 */
function migrateServersIndex(raw: unknown): ServersIndexData | undefined {
	if (!(isRecord(raw) && Array.isArray(raw.servers))) return undefined;
	const version = typeof raw.version === "number" ? raw.version : 0;
	if (raw.version !== undefined && version !== 0 && version !== SERVERS_INDEX_VERSION) return undefined;
	const servers = parseServerSummaries(raw.servers);
	return { version, servers, activeId: parseActiveId(raw.activeId, servers) };
}

/** Legacy v2 blob migrate: summaries plus each entry's inline jar, split apart. */
function migrateLegacyServersV2(raw: unknown): { servers: StoredServer[]; activeId: string | undefined } | undefined {
	if (!(isRecord(raw) && Array.isArray(raw.servers))) return undefined;
	const seen = new Set<string>();
	const servers: StoredServer[] = [];
	for (const entry of raw.servers) {
		const summary = parseServerSummary(entry);
		if (summary === undefined || seen.has(summary.id)) continue;
		seen.add(summary.id);
		const cookieJar = isRecord(entry) ? serializeJar(deserializeJar(entry.cookieJar)) : {};
		servers.push({ ...summary, cookieJar });
	}
	return { servers, activeId: parseActiveId(raw.activeId, servers) };
}

/**
 * Jar migrate chain: v1 is `{ version, cookieJar }`; v0 was a bare cookie
 * record or `{ cookieJar }` with no version. Anything else (future version,
 * wrong shape, unparseable) restores as an empty jar for that server only,
 * so one corrupt jar never signs the user out of every other server.
 */
function parseServerJar(raw: unknown): Record<string, string> {
	if (!isRecord(raw)) return {};
	if (raw.version !== undefined && raw.version !== 0 && raw.version !== SERVER_JAR_VERSION) return {};
	return serializeJar(deserializeJar(isRecord(raw.cookieJar) ? raw.cookieJar : raw));
}

function serializeServersIndex(servers: readonly StoredServer[], activeId: string | undefined): string {
	return JSON.stringify({
		version: SERVERS_INDEX_VERSION,
		activeId,
		servers: servers.map(({ id, serverUrl, userLabel, lastUsedAt }) => ({ id, serverUrl, userLabel, lastUsedAt })),
	});
}

function serializeServerJar(cookieJar: Record<string, string>): string {
	return JSON.stringify({ version: SERVER_JAR_VERSION, cookieJar });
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
	private indexDirty = false;
	private readonly dirtyJarIds = new Set<string>();
	private readonly removedJarIds = new Set<string>();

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
		if (!((await this.hydrateFromIndex()) || (await this.hydrateFromLegacyServers()))) {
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

	private markIndexDirty(): void {
		this.indexDirty = true;
	}

	private markJarDirty(serverId: string): void {
		this.dirtyJarIds.add(serverId);
		this.removedJarIds.delete(serverId);
	}

	private markJarRemoved(serverId: string): void {
		this.dirtyJarIds.delete(serverId);
		this.removedJarIds.add(serverId);
	}

	/**
	 * Loads the split index plus one jar per server. A corrupt jar restores
	 * as an empty jar for that server only; legacy keys left behind by an
	 * interrupted migration are cleaned up once the index exists.
	 */
	private async hydrateFromIndex(): Promise<boolean> {
		const index = migrateServersIndex(parseJson(await this.store.get(STORAGE_KEYS.serversIndex)));
		if (index === undefined) return false;
		this.servers = await Promise.all(
			index.servers.map(async (summary) => ({
				...summary,
				cookieJar: parseServerJar(parseJson(await this.store.get(serverJarKey(summary.id)))),
			})),
		);
		this.activeId = index.activeId;
		if ((await this.store.get(STORAGE_KEYS.serversLegacyV2)) !== undefined) await this.store.remove(STORAGE_KEYS.serversLegacyV2);
		if ((await this.store.get(STORAGE_KEYS.sessionLegacyV1)) !== undefined) await this.store.remove(STORAGE_KEYS.sessionLegacyV1);
		if (index.version !== SERVERS_INDEX_VERSION) {
			this.markIndexDirty();
			for (const server of this.servers) this.markJarDirty(server.id);
			await this.persist();
		}
		return true;
	}

	/** One-time split of the legacy v2 blob into the index and per-server jars. */
	private async hydrateFromLegacyServers(): Promise<boolean> {
		const raw = await this.store.get(STORAGE_KEYS.serversLegacyV2);
		if (raw === undefined) return false;
		const migrated = migrateLegacyServersV2(parseJson(raw));
		if (migrated === undefined) {
			await this.store.remove(STORAGE_KEYS.serversLegacyV2);
			return false;
		}
		this.servers = migrated.servers;
		this.activeId = migrated.activeId;
		this.markIndexDirty();
		for (const server of this.servers) this.markJarDirty(server.id);
		await this.persist();
		await this.store.remove(STORAGE_KEYS.serversLegacyV2);
		if ((await this.store.get(STORAGE_KEYS.sessionLegacyV1)) !== undefined) await this.store.remove(STORAGE_KEYS.sessionLegacyV1);
		return true;
	}

	private async migrateLegacySession(): Promise<void> {
		const legacyRaw = await this.store.get(STORAGE_KEYS.sessionLegacyV1);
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
					const entry: StoredServer = {
						id: originOf(legacyUrl) ?? legacyUrl,
						serverUrl: legacyUrl,
						userLabel: undefined,
						cookieJar: serializeJar(deserializeJar(jarRecord)),
						lastUsedAt: new Date().toISOString(),
					};
					this.servers = [entry];
					this.activeId = entry.id;
					this.markIndexDirty();
					this.markJarDirty(entry.id);
					await this.persist();
				}
			}
		} catch {
			return;
		}
		await this.store.remove(STORAGE_KEYS.sessionLegacyV1);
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
			this.markIndexDirty();
			await this.persist();
			return id;
		}
		const entry: StoredServer = { id, serverUrl, userLabel: undefined, cookieJar: {}, lastUsedAt: new Date().toISOString() };
		this.servers.push(entry);
		this.current = entry;
		this.jar = new Map();
		this.activeId = id;
		this.invalidateOriginAndCookieHeader();
		this.markIndexDirty();
		this.markJarDirty(id);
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
		this.markIndexDirty();
		await this.persist();
		return true;
	}

	async removeServer(id: string): Promise<void> {
		const existed = this.servers.some((server) => server.id === id);
		this.servers = this.servers.filter((server) => server.id !== id);
		if (existed) {
			this.markIndexDirty();
			this.markJarRemoved(id);
		}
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
		this.markIndexDirty();
		await this.persist();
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
			this.markJarDirty(target.id);
			await this.persist();
		}
		return applied;
	}

	async clearSession(): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = {};
		this.jar = new Map();
		this.invalidateOriginAndCookieHeader();
		this.markJarDirty(this.current.id);
		await this.persist();
	}

	private async persistCurrent(): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = serializeJar(this.jar);
		this.markJarDirty(this.current.id);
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
	 * Only the dirty index and dirty jars are written: a cookie rotation rewrites
	 * just that server's jar key, never every server's.
	 */
	private persist(): Promise<void> {
		const write = (async (): Promise<void> => {
			await this.persistTail;
			this.current = this.servers.find((server) => server.id === this.activeId);
			if (this.current) this.jar = deserializeJar(this.current.cookieJar);
			this.invalidateOriginAndCookieHeader();
			const writeIndex = this.indexDirty;
			const jarIds = [...this.dirtyJarIds];
			const removedJarIds = [...this.removedJarIds];
			this.indexDirty = false;
			this.dirtyJarIds.clear();
			this.removedJarIds.clear();
			try {
				const writes: Array<Promise<void>> = [];
				if (writeIndex) writes.push(this.store.set(STORAGE_KEYS.serversIndex, serializeServersIndex(this.servers, this.activeId)));
				for (const serverId of jarIds) {
					const server = this.servers.find((entry) => entry.id === serverId);
					if (server !== undefined) writes.push(this.store.set(serverJarKey(serverId), serializeServerJar(server.cookieJar)));
				}
				for (const serverId of removedJarIds) writes.push(this.store.remove(serverJarKey(serverId)));
				await Promise.all(writes);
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
