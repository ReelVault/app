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
// One-time cleanup of the pre-v2 session entry (with its old cookies) left on devices that last ran
// a version before servers.v2. Migration support only — remove this key and its cleanup in the next release.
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

/** One cookie name from a Set-Cookie rotation; `null` means the server expired that cookie. */
type CookieDelta = Map<string, string | null>;

interface IdentitySnapshot {
	servers: StoredServer[];
	activeId: string | undefined;
	currentId: string | undefined;
	jar: CookieJar;
	rotatedDeltas: Map<string, CookieDelta>;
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
	// The Set-Cookie delta each server last rotated in. A rollback must not lose a rotation that
	// landed while the rolled-back write was queued, but it must also undo the rolled-back action:
	// storing only the delta (not the whole jar the rotation was applied to) lets restore merge the
	// fresh server cookies onto the snapshot while the action's own jar mutation is reverted.
	private readonly rotatedDeltas = new Map<string, CookieDelta>();
	private restoreGeneration = 0;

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
			// Best-effort: a failed cleanup must not block startup, and the entry is never read.
			try {
				await this.store.remove(LEGACY_SESSION_KEY);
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
		const rollback = this.captureIdentity();
		const existing = this.servers.find((server) => server.id === id);
		if (existing) {
			existing.lastUsedAt = new Date().toISOString();
			this.current = existing;
			this.jar = deserializeJar(existing.cookieJar);
			this.activeId = id;
			this.invalidateOriginAndCookieHeader();
			await this.persistOrRollback(rollback);
			return id;
		}
		const entry: StoredServer = { id, serverUrl, userLabel: undefined, cookieJar: {}, lastUsedAt: new Date().toISOString() };
		this.servers.push(entry);
		this.current = entry;
		this.jar = new Map();
		this.activeId = id;
		this.invalidateOriginAndCookieHeader();
		await this.persistOrRollback(rollback);
		return id;
	}

	async switchServer(id: string): Promise<boolean> {
		const target = this.servers.find((server) => server.id === id);
		if (target === undefined) return false;
		const rollback = this.captureIdentity();
		target.lastUsedAt = new Date().toISOString();
		this.current = target;
		this.activeId = id;
		this.jar = deserializeJar(target.cookieJar);
		this.invalidateOriginAndCookieHeader();
		await this.persistOrRollback(rollback);
		return true;
	}

	async removeServer(id: string): Promise<void> {
		const rollback = this.captureIdentity();
		this.servers = this.servers.filter((server) => server.id !== id);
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
		this.jar.set(SESSION_COOKIE_PLAIN, token);
		this.jar.set(SESSION_COOKIE_SECURE, token);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrentOrRollback(rollback);
	}

	async ensureSessionToken(fallbackToken: string): Promise<void> {
		if (!this.current) return;
		for (const name of this.jar.keys()) {
			if (name.endsWith(SESSION_COOKIE_SUFFIX)) return;
		}
		const rollback = this.captureIdentity();
		this.jar.set(SESSION_COOKIE_PLAIN, fallbackToken);
		this.jar.set(SESSION_COOKIE_SECURE, fallbackToken);
		this.invalidateOriginAndCookieHeader();
		await this.persistCurrentOrRollback(rollback);
	}

	async setProfile(profileId: string, unlockToken?: string): Promise<void> {
		if (!this.current) return;
		const rollback = this.captureIdentity();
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
		await this.persistCurrentOrRollback(rollback);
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
		// Keep only what the server sent, merged over any rotation already recorded: the live jar
		// may carry a not-yet-saved identity mutation (a new profile, a cleared session) that a
		// rollback of that mutation must still undo when it re-applies this rotation.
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

	async clearSession(options?: { rollbackOnFailure?: boolean }): Promise<void> {
		if (!this.current) return;
		if (options?.rollbackOnFailure === false) {
			// The caller has already announced the end of the session (a revoked session), so the
			// in-memory jar stays cleared even when the write fails; the disk catches up on the
			// next successful write, exactly like a cookie rotation.
			this.current.cookieJar = {};
			this.jar = new Map();
			this.invalidateOriginAndCookieHeader();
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
		this.current.cookieJar = {};
		this.jar = new Map();
		this.invalidateOriginAndCookieHeader();
		await this.persistOrRollback(rollback);
	}

	private async persistCurrent(): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = serializeJar(this.jar);
		await this.persist();
	}

	private async persistCurrentOrRollback(rollback: IdentitySnapshot): Promise<void> {
		if (!this.current) return;
		this.current.cookieJar = serializeJar(this.jar);
		await this.persistOrRollback(rollback);
	}

	// Identity actions mutate the server list, the active server and the jar before persisting.
	// If the write fails, the in-memory identity must go back to the pre-action snapshot: the disk
	// still holds it, and the caller reports the failure, so memory, UI badges and disk stay aligned.
	private captureIdentity(): IdentitySnapshot {
		return {
			servers: this.servers.map((server) => ({ ...server, cookieJar: { ...server.cookieJar } })),
			activeId: this.activeId,
			currentId: this.current?.id,
			jar: new Map(this.jar),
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
		this.restoreGeneration += 1;
		this.invalidateOriginAndCookieHeader();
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
		const payloadAtCall = JSON.stringify({ servers: this.servers, activeId: this.activeId } satisfies StoredServers);
		const write = (async (): Promise<void> => {
			await this.persistTail;
			const payload =
				generationAtCall === this.restoreGeneration
					? payloadAtCall
					: JSON.stringify({ servers: this.servers, activeId: this.activeId } satisfies StoredServers);
			await this.store.set(SERVERS_KEY, payload);
			this.notifyListeners();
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
