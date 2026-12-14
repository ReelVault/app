import type { PushDeviceRegistration, RegisterPushDeviceRequest } from "@reelvault/sdk/common";
import type { PushStatus } from "./push-status";

export type PushPlatform = "android" | "ios";

export interface PushRegistration {
	readonly serverId: string;
	readonly profileId: string | undefined;
	readonly token: string;
	readonly deviceId: string;
}

export interface PendingPushRemoval {
	readonly serverId: string;
	readonly deviceId: string;
}

export interface PushTarget {
	readonly serverId: string;
	readonly profileId: string | undefined;
	readonly wanted: boolean;
}

export type PushTokenResult =
	| { readonly kind: "token"; readonly token: string }
	| { readonly kind: "unsupported" }
	| { readonly kind: "error" };

export interface PushRegistrationPorts {
	readonly platform: PushPlatform | undefined;
	readonly appVersion: string | undefined;
	activeServerId(): string | undefined;
	activeProfileId(): string | undefined;
	loadRegistration(): Promise<PushRegistration | undefined>;
	saveRegistration(registration: PushRegistration): Promise<void>;
	clearRegistration(): Promise<void>;
	loadPendingRemovals(): Promise<PendingPushRemoval[]>;
	savePendingRemovals(removals: readonly PendingPushRemoval[]): Promise<void>;
	requestPermission(): Promise<boolean>;
	fetchToken(): Promise<PushTokenResult>;
	registerDevice(request: RegisterPushDeviceRequest): Promise<PushDeviceRegistration>;
	unregisterDevice(deviceId: string): Promise<unknown>;
	subscribeToTokenChanges(listener: () => void): () => void;
	now?: () => number;
	publishStatus?: (status: PushStatus) => void;
}

interface PushRegistrar {
	sync(target: PushTarget): Promise<void>;
	refresh(): Promise<void>;
	/** A final release ends the session for good and forgets the target; a provisional one (before an identity action that may fail and roll back) keeps it for `restore`. */
	release(activeServerId: string, final?: boolean): Promise<void>;
	retry(): Promise<void>;
	restore(): Promise<void>;
}

const QUIET_REGISTRATION_CODES: ReadonlySet<string> = new Set(["notifications.push_disabled", "notifications.push_device_limit"]);

// A quiet refusal can clear server-side (push enabled, a device slot freed) while the app keeps
// running, so it expires: retried after this window instead of on every sync, and never on a loop.
const QUIET_REGISTRATION_RETRY_MS = 15 * 60 * 1000;

function errorCodeOf(error: unknown): string | undefined {
	if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
	return typeof error.code === "string" ? error.code : undefined;
}

function isActiveTarget(ports: PushRegistrationPorts, target: PushTarget): boolean {
	return ports.activeServerId() === target.serverId && ports.activeProfileId() === target.profileId;
}

function registrationKey(target: PushTarget, token: string): string {
	return JSON.stringify([target.serverId, target.profileId ?? null, token]);
}

function requestFor(
	ports: PushRegistrationPorts,
	platform: PushPlatform,
	token: string,
	profileId: string | undefined,
): RegisterPushDeviceRequest {
	return {
		token,
		platform,
		...(ports.appVersion === undefined ? {} : { appVersion: ports.appVersion }),
		...(profileId === undefined ? {} : { profileId }),
	};
}

async function bestEffort(task: () => Promise<unknown>): Promise<void> {
	try {
		await task();
	} catch {
		return;
	}
}

async function attempt(task: () => Promise<unknown>): Promise<boolean> {
	try {
		await task();
		return true;
	} catch {
		return false;
	}
}

async function resolveToken(ports: PushRegistrationPorts): Promise<string | PushStatus> {
	let granted: boolean;
	try {
		granted = await ports.requestPermission();
	} catch {
		return { kind: "error" };
	}
	if (!granted) return { kind: "permissionDenied" };
	let tokenResult: PushTokenResult;
	try {
		tokenResult = await ports.fetchToken();
	} catch {
		return { kind: "error" };
	}
	if (tokenResult.kind === "unsupported") return { kind: "unsupported" };
	if (tokenResult.kind === "error") return { kind: "error" };
	return tokenResult.token;
}

function sameRemoval(left: PendingPushRemoval, right: PendingPushRemoval): boolean {
	return left.serverId === right.serverId && left.deviceId === right.deviceId;
}

interface SettledRegistration {
	readonly key: string;
	// When the server quietly refused this registration; undefined once actually registered.
	readonly quietAt: number | undefined;
	readonly refusalCode: string | undefined;
	readonly deviceId: string | undefined;
}

export function createPushRegistrar(ports: PushRegistrationPorts): PushRegistrar {
	let target: PushTarget | undefined;
	// The target a provisional release removed, kept only so a failed identity save can undo
	// that release. A plain sync supersedes it, a final release forgets it, and refresh()
	// never uses it: after a real release the target stays gone until the follower syncs again.
	let releasedTarget: PushTarget | undefined;
	let settled: SettledRegistration | undefined;
	let queue: Promise<void> = Promise.resolve();
	const clockNow = ports.now ?? ((): number => Date.now());

	function enqueue(task: () => Promise<void>): Promise<void> {
		const run = (async (): Promise<void> => {
			await queue;
			await bestEffort(task);
		})();
		queue = run;
		return run;
	}

	function publish(status: PushStatus): void {
		try {
			ports.publishStatus?.(status);
		} catch {
			return;
		}
	}

	async function queueRemoval(removal: PendingPushRemoval): Promise<void> {
		const pending = await ports.loadPendingRemovals();
		if (pending.some((entry) => sameRemoval(entry, removal))) return;
		await ports.savePendingRemovals([...pending, removal]);
	}

	async function dropRemovals(removals: readonly PendingPushRemoval[]): Promise<void> {
		const pending = await ports.loadPendingRemovals();
		await ports.savePendingRemovals(pending.filter((entry) => !removals.some((removal) => sameRemoval(entry, removal))));
	}

	async function removeDevice(removal: PendingPushRemoval): Promise<void> {
		const reachable = ports.activeServerId() === removal.serverId;
		if (reachable && (await attempt(() => ports.unregisterDevice(removal.deviceId)))) return;
		await queueRemoval(removal);
	}

	async function flushRemovals(serverId: string): Promise<void> {
		if (ports.activeServerId() !== serverId) return;
		const pending = (await ports.loadPendingRemovals()).filter((removal) => removal.serverId === serverId);
		const outcomes = await Promise.all(pending.map((removal) => attempt(() => ports.unregisterDevice(removal.deviceId))));
		const done = pending.filter((_, index) => outcomes[index]);
		if (done.length > 0) await dropRemovals(done);
	}

	async function releaseFor(serverId: string): Promise<void> {
		settled = undefined;
		publish({ kind: "idle" });
		await flushRemovals(serverId);
		const current = await ports.loadRegistration();
		if (current === undefined || current.serverId !== serverId) return;
		await removeDevice({ serverId, deviceId: current.deviceId });
		await ports.clearRegistration();
	}

	async function saveDeviceRegistration(next: PushTarget, token: string, registration: PushDeviceRegistration): Promise<boolean> {
		const previous = await ports.loadRegistration();
		if (previous !== undefined && previous.deviceId !== registration.device.id) {
			await removeDevice({ serverId: previous.serverId, deviceId: previous.deviceId });
		}
		if (!isActiveTarget(ports, next)) return false;
		await ports.saveRegistration({ serverId: next.serverId, profileId: next.profileId, token, deviceId: registration.device.id });
		return isActiveTarget(ports, next);
	}

	function publishSettled(next: PushTarget, key: string): boolean {
		if (settled?.key !== key) return false;
		if (settled.quietAt !== undefined && clockNow() - settled.quietAt >= QUIET_REGISTRATION_RETRY_MS) return false;
		if (settled.refusalCode !== undefined) publish({ kind: "refused", code: settled.refusalCode });
		else if (settled.deviceId !== undefined) {
			publish({ kind: "registered", serverId: next.serverId, profileId: next.profileId, deviceId: settled.deviceId });
		}
		return true;
	}

	async function registerFor(next: PushTarget): Promise<void> {
		try {
			await flushRemovals(next.serverId);
			if (!isActiveTarget(ports, next)) return;
			const platform = ports.platform;
			if (platform === undefined) {
				publish({ kind: "unsupported" });
				return;
			}
			// Publishing before the token resolves replaces a previous identity's saved status right away.
			publish({ kind: "registering" });
			const token = await resolveToken(ports);
			if (!isActiveTarget(ports, next)) return;
			if (typeof token !== "string") {
				publish(token);
				return;
			}
			const key = registrationKey(next, token);
			if (publishSettled(next, key)) return;

			let registration: PushDeviceRegistration;
			try {
				registration = await ports.registerDevice(requestFor(ports, platform, token, next.profileId));
			} catch (error) {
				if (!isActiveTarget(ports, next)) return;
				const code = errorCodeOf(error);
				if (code === undefined) {
					publish({ kind: "error" });
				} else {
					publish({ kind: "refused", code });
					if (QUIET_REGISTRATION_CODES.has(code)) {
						settled = { key, quietAt: clockNow(), refusalCode: code, deviceId: undefined };
					}
				}
				return;
			}
			if (!isActiveTarget(ports, next)) return;
			if (!(await saveDeviceRegistration(next, token, registration))) return;

			settled = { key, quietAt: undefined, refusalCode: undefined, deviceId: registration.device.id };
			publish({ kind: "registered", serverId: next.serverId, profileId: next.profileId, deviceId: registration.device.id });
		} catch {
			if (isActiveTarget(ports, next)) publish({ kind: "error" });
		}
	}

	function runTarget(next: PushTarget): Promise<void> {
		return next.wanted ? registerFor(next) : releaseFor(next.serverId);
	}

	return {
		sync(next) {
			target = next;
			releasedTarget = undefined;
			return enqueue(() => runTarget(next));
		},
		refresh() {
			const current = target;
			return current === undefined ? Promise.resolve() : enqueue(() => runTarget(current));
		},
		retry() {
			const current = target;
			return current === undefined
				? Promise.resolve()
				: enqueue(async () => {
						settled = undefined;
						await runTarget(current);
					});
		},
		release(activeServerId, final = false) {
			if (final) releasedTarget = undefined;
			else if (target?.serverId === activeServerId) releasedTarget = target;
			target = undefined;
			return enqueue(() => releaseFor(activeServerId));
		},
		restore() {
			const current = releasedTarget;
			if (current === undefined) return Promise.resolve();
			releasedTarget = undefined;
			target = current;
			return enqueue(() => runTarget(current));
		},
	};
}

let attachedRegistrar: PushRegistrar | undefined;

export function attachPushRegistrar(registrar: PushRegistrar): () => void {
	attachedRegistrar = registrar;
	return () => {
		if (attachedRegistrar === registrar) attachedRegistrar = undefined;
	};
}

const RELEASE_WAIT_MS = 3_000;

async function settleWithin(task: Promise<void>, waitMs: number): Promise<void> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<void>((resolve) => {
		timer = setTimeout(resolve, waitMs);
	});
	try {
		await Promise.race([task, timeout]);
	} finally {
		clearTimeout(timer);
	}
}

export function releasePushRegistration(activeServerId: string | undefined, options?: { waitMs?: number; final?: boolean }): Promise<void> {
	if (attachedRegistrar === undefined || activeServerId === undefined) return Promise.resolve();
	return settleWithin(attachedRegistrar.release(activeServerId, options?.final ?? false), options?.waitMs ?? RELEASE_WAIT_MS);
}

export function restorePushRegistration(waitMs: number = RELEASE_WAIT_MS): Promise<void> {
	if (attachedRegistrar === undefined) return Promise.resolve();
	return settleWithin(attachedRegistrar.restore(), waitMs);
}

export function retryPushRegistration(): Promise<void> {
	if (attachedRegistrar === undefined) return Promise.resolve();
	return attachedRegistrar.retry();
}

function isText(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

export function serializePushRegistration(registration: PushRegistration): string {
	return JSON.stringify(registration);
}

export function parsePushRegistration(raw: string | undefined): PushRegistration | undefined {
	if (raw === undefined) return undefined;
	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return undefined;
	}
	if (typeof value !== "object" || value === null) return undefined;
	const serverId = "serverId" in value ? value.serverId : undefined;
	const deviceId = "deviceId" in value ? value.deviceId : undefined;
	const token = "token" in value ? value.token : undefined;
	const profileId = "profileId" in value ? value.profileId : undefined;
	if (isText(serverId) && isText(deviceId) && isText(token) && (profileId === undefined || isText(profileId))) {
		return { serverId, deviceId, token, profileId };
	}
	return undefined;
}

export function serializePendingRemovals(removals: readonly PendingPushRemoval[]): string {
	return JSON.stringify(removals);
}

function parsePendingRemoval(value: unknown): PendingPushRemoval | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const serverId = "serverId" in value ? value.serverId : undefined;
	const deviceId = "deviceId" in value ? value.deviceId : undefined;
	if (isText(serverId) && isText(deviceId)) return { serverId, deviceId };
	return undefined;
}

export function parsePendingRemovals(raw: string | undefined): PendingPushRemoval[] {
	if (raw === undefined) return [];
	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return [];
	}
	if (!Array.isArray(value)) return [];
	const removals: PendingPushRemoval[] = [];
	for (const entry of value) {
		const removal = parsePendingRemoval(entry);
		if (removal !== undefined) removals.push(removal);
	}
	return removals;
}
