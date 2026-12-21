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
import { normalizeIdentity, type QueryIdentity } from "./identity";
import type { PersistentStore } from "./persistent-store";
import { SERVER_JAR_VERSION, serverJarKey, SERVERS_INDEX_VERSION, STORAGE_KEYS } from "./storage-keys";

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

/** One cookie name from a Set-Cookie rotation; `null` means the server expired that cookie. */
type CookieDelta = Map<string, string | null>;

interface IdentitySnapshot {
	servers: StoredServer[];
	activeId: string | undefined;
	currentId: string | undefined;
	jar: CookieJar;
	outboxProfileId: string | undefined;
	rotatedDeltas: Map<string, CookieDelta>;
}

interface ClearSessionOptions {
	rollbackOnFailure?: boolean;
	/** Keep the last profile for outbox ownership after a server-side expiry removed the jar. */
	retainOutboxProfile?: boolean;
}

function cookieDeltasEqual(left: CookieDelta | undefined, right: CookieDelta | undefined): boolean {
	if (left === right) return true;
	if (left === undefined || right === undefined) return false;
	if (left.size !== right.size) return false;
	for (const [name, value] of left) {
		if (!right.has(name) || right.get(name) !== value) return false;
	}
	return true;
}

function changedCookieDelta(live: CookieDelta, snapshot: CookieDelta | undefined): CookieDelta {
	const changed: CookieDelta = new Map();
	for (const [name, value] of live) {
		if (snapshot?.get(name) !== value) changed.set(name, value);
	}
	return changed;
}

function applyDeltaToJar(jar: CookieJar, delta: CookieDelta): CookieJar {
	const next = new Map(jar);
	for (const [name, value] of delta) {
		if (value === null) next.delete(name);
		else next.set(name, value);
	}
	return next;
}

function isHttpsServerUrl(serverUrl: string | undefined): boolean {
	if (serverUrl === undefined) return false;
	try {
		return new URL(serverUrl).protocol === "https:";
	} catch {
		return false;
	}
}

/**
 * The session cookie name the server's scheme uses: `__Secure-` is an HTTPS-only prefix.
 * The configured server URL decides the name, not what a reverse proxy forwards: when an
 * HTTPS-terminating proxy makes the server expect the `__Secure-` cookie, connecting to
 * that deployment with an `http://` URL sends the plain cookie the server rejects. Use
 * the public `https://` URL for proxied servers (see README, server addresses).
 */
function sessionCookieName(serverUrl: string | undefined): typeof SESSION_COOKIE_PLAIN | typeof SESSION_COOKIE_SECURE {
	return isHttpsServerUrl(serverUrl) ? SESSION_COOKIE_SECURE : SESSION_COOKIE_PLAIN;
}

/**
 * What goes on the wire: a jar that still holds both session-token variants (written by
 * older versions, which sent both) sends only the one matching the server's scheme.
 * The other variant stays in the jar - reading it back is what keeps an old install
 * signed in - but it is never replayed next to the right one.
 */
function wireJar(jar: CookieJar, serverUrl: string | undefined): CookieJar {
	if (!(jar.has(SESSION_COOKIE_PLAIN) && jar.has(SESSION_COOKIE_SECURE))) return jar;
	const next = new Map(jar);
	next.delete(isHttpsServerUrl(serverUrl) ? SESSION_COOKIE_PLAIN : SESSION_COOKIE_SECURE);
	return next;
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
	// Which persist() call last owned the index / a jar: a failed write hands its flags back
	// only when no later queued write owns the same entry and will land after it.
	private persistSequence = 0;
	private latestIndexWriteSequence = 0;
	private readonly latestJarWriteSequence = new Map<string, number>();
	// The Set-Cookie delta each server last rotated in. A rollback must not lose a rotation that
	// landed while the rolled-back write was queued, but it must also undo the rolled-back action:
	// storing only the delta (not the whole jar the rotation was applied to) lets restore merge the
	// fresh server cookies onto the snapshot while the action's own jar mutation is reverted.
	private readonly rotatedDeltas = new Map<string, CookieDelta>();
	private restoreGeneration = 0;
	// The profile an expired session belonged to. The jar is cleared on a 401, but a
	// write queued afterwards still belongs to that profile and must replay for it.
	private retainedOutboxProfileId: string | undefined;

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
			// Best-effort: the pre-v2 session entry is never carried over now; a failed cleanup must not block startup.
			try {
				await this.store.remove(STORAGE_KEYS.sessionLegacyV1);
			} catch {
				noop();
			}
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
	 * as an empty jar for that server only. The legacy blob is removed only
	 * once every jar in the index is present: a missing jar next to a legacy
	 * blob means the migration was interrupted before the jars landed, so
	 * the caller falls back to migrating from the legacy source instead.
	 */
	private async hydrateFromIndex(): Promise<boolean> {
		const index = migrateServersIndex(parseJson(await this.store.get(STORAGE_KEYS.serversIndex)));
		if (index === undefined) return false;
		const [rawJars, legacy] = await Promise.all([
			Promise.all(index.servers.map((summary) => this.store.get(serverJarKey(summary.id)))),
			this.store.get(STORAGE_KEYS.serversLegacyV2),
		]);
		if (legacy !== undefined && rawJars.some((raw) => raw === undefined)) return false;
		this.servers = index.servers.map((summary, position) => ({
			...summary,
			cookieJar: parseServerJar(parseJson(rawJars[position])),
		}));
		this.activeId = index.activeId;
		if (index.version !== SERVERS_INDEX_VERSION) {
			this.markIndexDirty();
			for (const server of this.servers) this.markJarDirty(server.id);
			await this.persist();
		}
		if (legacy !== undefined) await this.store.remove(STORAGE_KEYS.serversLegacyV2);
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
		return true;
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

	/** The profile outbox writes belong to: the live selection, or the one an expired session kept. */
	get outboxProfileId(): string | undefined {
		return this.currentProfileId ?? this.retainedOutboxProfileId;
	}

	/** The identity a request bound to the active server belongs to. */
	get identity(): QueryIdentity {
		return normalizeIdentity({ serverId: this.activeId, profileId: this.currentProfileId });
	}

	serverUrlForId(serverId: string): string | undefined {
		return this.servers.find((server) => server.id === serverId)?.serverUrl;
	}

	cookieHeaderForServer(serverId: string): string | undefined {
		if (this.current?.id === serverId) return this.getCookieHeader();
		const target = this.servers.find((server) => server.id === serverId);
		return target === undefined ? undefined : buildCookieHeader(wireJar(deserializeJar(target.cookieJar), target.serverUrl));
	}

	profileIdForServer(serverId: string): string | undefined {
		if (this.current?.id === serverId) return this.jar.get(PROFILE_COOKIE);
		const target = this.servers.find((server) => server.id === serverId);
		return target === undefined ? undefined : deserializeJar(target.cookieJar).get(PROFILE_COOKIE);
	}

	isSameOriginForServer(url: string, serverId: string): boolean {
		const serverUrl = this.serverUrlForId(serverId);
		if (serverUrl === undefined) return false;
		const baseOrigin = originOf(serverUrl);
		return baseOrigin !== undefined && originOf(url) === baseOrigin;
	}

	getCookieHeader(): string | undefined {
		if (!this.cookieHeaderCacheValid) {
			this.cachedCookieHeader = buildCookieHeader(wireJar(this.jar, this.current?.serverUrl));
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
		const rollback = this.captureIdentity();
		this.retainedOutboxProfileId = undefined;
		const existing = this.servers.find((server) => server.id === id);
		if (existing) {
			existing.lastUsedAt = new Date().toISOString();
			this.current = existing;
			this.jar = deserializeJar(existing.cookieJar);
			this.activeId = id;
			this.invalidateOriginAndCookieHeader();
			this.markIndexDirty();
			await this.persistOrRollback(rollback);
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
		await this.persistOrRollback(rollback);
		return id;
	}

	async switchServer(id: string): Promise<boolean> {
		const target = this.servers.find((server) => server.id === id);
		if (target === undefined) return false;
		const rollback = this.captureIdentity();
		this.retainedOutboxProfileId = undefined;
		target.lastUsedAt = new Date().toISOString();
		this.current = target;
		this.activeId = id;
		this.jar = deserializeJar(target.cookieJar);
		this.invalidateOriginAndCookieHeader();
		this.markIndexDirty();
		await this.persistOrRollback(rollback);
		return true;
	}

	async removeServer(id: string): Promise<void> {
		const existed = this.servers.some((server) => server.id === id);
		const rollback = this.captureIdentity();
		if (this.activeId === id) this.retainedOutboxProfileId = undefined;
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
		await this.persistOrRollback(rollback);
	}

	async setSessionToken(token: string): Promise<void> {
		if (!this.current) return;
		const rollback = this.captureIdentity();
		const name = sessionCookieName(this.current.serverUrl);
		this.jar.delete(name === SESSION_COOKIE_PLAIN ? SESSION_COOKIE_SECURE : SESSION_COOKIE_PLAIN);
		this.jar.set(name, token);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrentOrRollback(rollback);
	}

	async ensureSessionToken(fallbackToken: string): Promise<void> {
		if (!this.current) return;
		// Either variant counts as an existing session: an old install may hold only the other one.
		for (const name of this.jar.keys()) {
			if (name.endsWith(SESSION_COOKIE_SUFFIX)) return;
		}
		const rollback = this.captureIdentity();
		this.jar.set(sessionCookieName(this.current.serverUrl), fallbackToken);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrentOrRollback(rollback);
	}

	async setProfile(profileId: string, unlockToken?: string): Promise<void> {
		if (!this.current) return;
		const rollback = this.captureIdentity();
		this.retainedOutboxProfileId = undefined;
		this.jar.set(PROFILE_COOKIE, profileId);
		if (unlockToken !== undefined) this.jar.set(UNLOCK_COOKIE, unlockToken);
		else this.jar.delete(UNLOCK_COOKIE);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrentOrRollback(rollback);
	}

	async setUserLabel(userLabel: string): Promise<void> {
		if (!this.current) return;
		const rollback = this.captureIdentity();
		this.current.userLabel = userLabel;
		this.markIndexDirty();
		// The label lives in the server index, not the jar: rewriting the jar here would queue an extra write for unchanged cookies.
		await this.persistOrRollback(rollback);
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
		for (const parsed of parsedCookies) {
			next = mergeParsedSetCookie(next, parsed);
			// A profile cookie set or removed by the server supersedes the expired-session hint.
			if (isActive && parsed.name === PROFILE_COOKIE) this.retainedOutboxProfileId = undefined;
		}
		const applied = parsedCookies.length;
		if (applied === 0 || cookieJarsEqual(baseJar, next)) return applied;
		const delta: CookieDelta = new Map(this.rotatedDeltas.get(target.id));
		for (const parsed of parsedCookies) {
			delta.set(parsed.name, parsed.expired || parsed.value.length === 0 ? null : parsed.value);
		}
		this.rotatedDeltas.set(target.id, delta);
		try {
			if (isActive) {
				this.jar = next;
				this.invalidateOriginAndCookieHeader();
				await this.persistCurrent();
			} else {
				target.cookieJar = serializeJar(next);
				this.markJarDirty(target.id);
				await this.persist();
			}
		} catch (error) {
			// The rotation stays in the in-memory jar, so listeners must hear about it even though
			// the write failed; otherwise the player keeps sending the pre-rotation header.
			this.notifyListeners();
			throw error;
		}
		return applied;
	}

	async clearSession(options?: ClearSessionOptions): Promise<void> {
		if (!this.current) return;
		if (options?.rollbackOnFailure === false) {
			// The caller has already announced the end of the session (a revoked session), so the
			// in-memory jar stays cleared even when the write fails; the disk catches up on the
			// next successful write, exactly like a cookie rotation.
			this.retainedOutboxProfileId =
				options.retainOutboxProfile === true ? (this.currentProfileId ?? this.retainedOutboxProfileId) : undefined;
			this.current.cookieJar = {};
			this.jar = new Map();
			this.invalidateOriginAndCookieHeader();
			this.markJarDirty(this.current.id);
			try {
				await this.persist();
			} catch (error) {
				// The jar stays cleared in memory, so listeners must hear about it despite the failed write.
				this.notifyListeners();
				throw error;
			}
			return;
		}
		const rollback = this.captureIdentity();
		this.retainedOutboxProfileId =
			options?.retainOutboxProfile === true ? (this.currentProfileId ?? this.retainedOutboxProfileId) : undefined;
		this.current.cookieJar = {};
		this.jar = new Map();
		this.invalidateOriginAndCookieHeader();
		this.markJarDirty(this.current.id);
		await this.persistOrRollback(rollback);
	}

	private async persistCurrent(): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = serializeJar(this.jar);
		this.markJarDirty(this.current.id);
		await this.persist();
	}

	private async persistCurrentOrRollback(rollback: IdentitySnapshot): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = serializeJar(this.jar);
		this.markJarDirty(this.current.id);
		await this.persistOrRollback(rollback);
	}

	// Identity actions mutate the server list, the active server and the jar before persisting.
	// If the write fails, the in-memory identity must go back to the pre-action snapshot and the
	// caller reports the failure; the restore marks the snapshot dirty because an earlier jar
	// write of the failed persist may already have landed on disk ahead of it.
	private captureIdentity(): IdentitySnapshot {
		return {
			servers: this.servers.map((server) => ({ ...server, cookieJar: { ...server.cookieJar } })),
			activeId: this.activeId,
			currentId: this.current?.id,
			jar: new Map(this.jar),
			outboxProfileId: this.retainedOutboxProfileId,
			rotatedDeltas: new Map(Array.from(this.rotatedDeltas, ([id, delta]) => [id, new Map(delta)] as const)),
		};
	}

	private restoreIdentity(snapshot: IdentitySnapshot): void {
		// Rotations that landed after the snapshot was taken belong to responses already in
		// flight, not to the failed action: merge their deltas onto the snapshot instead of
		// taking their jars wholesale, so the action's own jar mutation still rolls back. Only
		// entries changed since the snapshot merge: the cumulative delta may hold cookies the
		// jar legitimately moved past (sign-out, sign-in, profile pick) before the snapshot,
		// and re-applying those would resurrect them over the snapshot's jar.
		let currentDelta: CookieDelta | undefined;
		for (const server of snapshot.servers) {
			const delta = this.rotatedDeltas.get(server.id);
			if (delta === undefined || cookieDeltasEqual(delta, snapshot.rotatedDeltas.get(server.id))) continue;
			const changed = changedCookieDelta(delta, snapshot.rotatedDeltas.get(server.id));
			if (changed.size === 0) continue;
			server.cookieJar = serializeJar(applyDeltaToJar(deserializeJar(server.cookieJar), changed));
			if (server.id === snapshot.currentId) currentDelta = changed;
		}
		this.servers = snapshot.servers;
		this.activeId = snapshot.activeId;
		this.current = snapshot.currentId === undefined ? undefined : this.servers.find((server) => server.id === snapshot.currentId);
		this.jar = currentDelta === undefined ? new Map(snapshot.jar) : applyDeltaToJar(snapshot.jar, currentDelta);
		this.retainedOutboxProfileId = snapshot.outboxProfileId;
		this.restoreGeneration += 1;
		this.invalidateOriginAndCookieHeader();
		// Jars land before the index, so a failed index write can leave the disk holding the
		// rolled-back action's jar state (written or removed) while memory was restored.
		// Mark the restored state dirty so the next persist rewrites disk==memory.
		this.markIndexDirty();
		for (const server of this.servers) this.markJarDirty(server.id);
	}

	private async persistOrRollback(rollback: IdentitySnapshot): Promise<void> {
		try {
			await this.persist();
		} catch (error) {
			this.restoreIdentity(rollback);
			this.notifyListeners();
			throw error;
		}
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
	 * Nothing a failed write owned reached disk, so hand its flags back: the next successful
	 * persist then rewrites disk == memory even for rotations and no-rollback clears, whose
	 * in-memory state stays. A later queued write that already captured the same entry owns
	 * it instead and lands after the failed one.
	 */
	private restoreUnwrittenFlags(
		writeIndexAtCall: boolean,
		jarIdsAtCall: readonly string[],
		removedJarIdsAtCall: readonly string[],
		sequenceAtCall: number,
	): void {
		if (writeIndexAtCall && this.latestIndexWriteSequence === sequenceAtCall) this.markIndexDirty();
		for (const serverId of jarIdsAtCall) {
			if (this.latestJarWriteSequence.get(serverId) === sequenceAtCall) this.markJarDirty(serverId);
		}
		for (const serverId of removedJarIdsAtCall) {
			if (this.latestJarWriteSequence.get(serverId) === sequenceAtCall) this.markJarRemoved(serverId);
		}
	}

	/**
	 * Writes are serialized on a promise chain and the snapshot is built when a write runs,
	 * so parallel rotations cannot land an older snapshot on disk after a newer one.
	 * Only the dirty index and dirty jars are written: a cookie rotation rewrites
	 * just that server's jar key, never every server's.
	 * Writes are serialized on a promise chain in call order, and the payload is built when
	 * persist() is called, so an older queued write cannot serialize the state a later identity
	 * action mutated while it waited. A write queued before a rollback is the exception: the
	 * restored identity replaces its payload when it runs, so it cannot resurrect the state the
	 * rollback just undid. Listeners are notified after a successful write; a failed identity
	 * write notifies from persistOrRollback after the restore, and a failed rotation write
	 * notifies from applySetCookies because the rotation stays in the in-memory jar.
	 */
	private persist(): Promise<void> {
		const generationAtCall = this.restoreGeneration;
		// What this write owns, snapshotted now: a later mutation marks again and its own write persists it.
		const writeIndexAtCall = this.indexDirty;
		const jarIdsAtCall = [...this.dirtyJarIds];
		const removedJarIdsAtCall = [...this.removedJarIds];
		const sequenceAtCall = ++this.persistSequence;
		if (writeIndexAtCall) this.latestIndexWriteSequence = sequenceAtCall;
		for (const serverId of [...jarIdsAtCall, ...removedJarIdsAtCall]) this.latestJarWriteSequence.set(serverId, sequenceAtCall);
		const indexPayloadAtCall = writeIndexAtCall ? serializeServersIndex(this.servers, this.activeId) : undefined;
		const jarPayloadsAtCall = new Map(
			jarIdsAtCall.map((serverId) => {
				const server = this.servers.find((entry) => entry.id === serverId);
				return [serverId, server === undefined ? undefined : serializeServerJar(server.cookieJar)];
			}),
		);
		this.indexDirty = false;
		this.dirtyJarIds.clear();
		this.removedJarIds.clear();
		const write = (async (): Promise<void> => {
			try {
				await this.persistTail;
				this.current = this.servers.find((server) => server.id === this.activeId);
				if (this.current) this.jar = deserializeJar(this.current.cookieJar);
				this.invalidateOriginAndCookieHeader();
				const rolledBack = generationAtCall !== this.restoreGeneration;
				const jarWrites: Array<Promise<void>> = [];
				for (const serverId of jarIdsAtCall) {
					const server = this.servers.find((entry) => entry.id === serverId);
					if (server === undefined) continue;
					const payload = rolledBack
						? serializeServerJar(server.cookieJar)
						: (jarPayloadsAtCall.get(serverId) ?? serializeServerJar(server.cookieJar));
					jarWrites.push(this.store.set(serverJarKey(serverId), payload));
				}
				for (const serverId of removedJarIdsAtCall) jarWrites.push(this.store.remove(serverJarKey(serverId)));
				await Promise.all(jarWrites);
				// The index lands only after the jars it lists: an interrupted write must
				// never leave an index pointing at jars that did not make it to disk.
				if (writeIndexAtCall) {
					const payload = rolledBack
						? serializeServersIndex(this.servers, this.activeId)
						: (indexPayloadAtCall ?? serializeServersIndex(this.servers, this.activeId));
					await this.store.set(STORAGE_KEYS.serversIndex, payload);
				}
				// A failed write is notified by the caller that owns the rollback or the in-memory catch-up.
				this.notifyListeners();
			} catch (error) {
				this.restoreUnwrittenFlags(writeIndexAtCall, jarIdsAtCall, removedJarIdsAtCall, sequenceAtCall);
				throw error;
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
