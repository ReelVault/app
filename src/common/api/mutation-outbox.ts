import { NetworkError, ReelVaultError, ReelVaultValidationError, TimeoutError } from "@reelvault/sdk/client";
import { ERROR_CODES } from "@reelvault/sdk/common";

import { safeUuid } from "@/common/lib/uuid";

import type { PersistentStore } from "./persistent-store";

interface WatchlistOperationPayload {
	metadataId: string;
	/** The desired end state, so a replay is idempotent. */
	inDefaultList: boolean;
}

interface RatingOperationPayload {
	metadataId: string;
	/** The desired rating; null clears it. */
	rating: number | null;
}

interface WatchedOperationPayload {
	/** Concrete media file ids, or the series metadataId whose files are resolved at replay. */
	ids?: string[];
	metadataId?: string;
	watched: boolean;
}

export interface PlaybackProgressOperationPayload {
	mediaFileId: string;
	position: number;
	audioStreamIndex?: number | undefined;
	subtitleId?: string | null | undefined;
}

export type ContinueWatchingAction = "watched" | "reset" | "dismiss" | "restore";

interface ContinueWatchingOperationPayload {
	action: ContinueWatchingAction;
	metadataId: string;
	mediaFileId: string;
}

interface QueuedOperationBase {
	id: string;
	key: string;
	/** Server URL and profile the operation was queued under; only that owner replays it. */
	owner: string;
	queuedAt: number;
	/** Conflicts (409) this operation has survived; absent on entries queued before attempts were counted. */
	attempts?: number;
	/** The status of the most recent conflict attempt. */
	lastStatus?: number;
}

type QueuedOperationVariant =
	| { kind: "watchlist"; payload: WatchlistOperationPayload }
	| { kind: "rating"; payload: RatingOperationPayload }
	| { kind: "watched"; payload: WatchedOperationPayload }
	| { kind: "playback-progress"; payload: PlaybackProgressOperationPayload }
	| { kind: "continue-watching"; payload: ContinueWatchingOperationPayload };

export type QueuedOperation = QueuedOperationBase & QueuedOperationVariant;

/** An operation before its owner (the active server and profile) is stamped on it. */
export type QueuedOperationDraft = { key: string } & QueuedOperationVariant;

export type QueuedOperationInput = QueuedOperationDraft & { owner: string };

const OPERATION_KINDS: ReadonlySet<string> = new Set(["watchlist", "rating", "watched", "playback-progress", "continue-watching"]);

/** Returns a copy of the operation with the envelope fields stamped on; the kind check keeps the old throw for corrupt values. */
function withEnvelope<T extends { kind: string }, E extends object>(operation: T, envelope: E): T & E {
	if (!OPERATION_KINDS.has(operation.kind)) throw new Error("Unknown queued operation kind");
	return { ...operation, ...envelope };
}

export function withOwner(draft: QueuedOperationDraft, owner: string): QueuedOperationInput {
	return withEnvelope(draft, { owner });
}

export function watchlistOperationKey(metadataId: string): string {
	return `watchlist:${metadataId}`;
}

export function ratingOperationKey(metadataId: string): string {
	return `rating:${metadataId}`;
}

export function watchedOperationKey(ids: readonly string[]): string {
	return `watched:${[...ids].toSorted().join(",")}`;
}

export function watchedTitleOperationKey(metadataId: string): string {
	return `watched-title:${metadataId}`;
}

export function playbackProgressOperationKey(mediaFileId: string): string {
	return `playback-progress:${mediaFileId}`;
}

export function continueWatchingOperationKey(action: ContinueWatchingAction, metadataId: string): string {
	return `continue-watching:${action}:${metadataId}`;
}

/**
 * The coalescing rule for playback progress: the latest position wins (queue order,
 * not wall-clock), while the stream preferences come from the newest write that
 * carries them. The server accepts rewinds, so a later rewind must not be replaced
 * by an earlier, further position.
 */
export function mergePlaybackProgress(
	existing: PlaybackProgressOperationPayload,
	incoming: PlaybackProgressOperationPayload,
): PlaybackProgressOperationPayload {
	const merged: PlaybackProgressOperationPayload = {
		mediaFileId: incoming.mediaFileId,
		position: incoming.position,
	};
	const audioStreamIndex = incoming.audioStreamIndex ?? existing.audioStreamIndex;
	if (audioStreamIndex !== undefined) merged.audioStreamIndex = audioStreamIndex;
	const subtitleId = incoming.subtitleId !== undefined ? incoming.subtitleId : existing.subtitleId;
	if (subtitleId !== undefined) merged.subtitleId = subtitleId;
	return merged;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function isValidPayload(kind: string, payload: unknown): boolean {
	if (!isRecord(payload)) return false;
	switch (kind) {
		case "watchlist":
			return typeof payload.metadataId === "string" && typeof payload.inDefaultList === "boolean";
		case "rating":
			return typeof payload.metadataId === "string" && (typeof payload.rating === "number" || payload.rating === null);
		case "watched":
			return (
				typeof payload.watched === "boolean" &&
				(isStringArray(payload.ids) || (typeof payload.metadataId === "string" && payload.metadataId.length > 0))
			);
		case "playback-progress":
			return (
				typeof payload.mediaFileId === "string" &&
				typeof payload.position === "number" &&
				Number.isFinite(payload.position) &&
				(payload.audioStreamIndex === undefined || typeof payload.audioStreamIndex === "number") &&
				(payload.subtitleId === undefined || typeof payload.subtitleId === "string" || payload.subtitleId === null)
			);
		case "continue-watching":
			// The legacy duration field is accepted on already-queued operations but never read:
			// marking watched is a watched-history write, not a progress position.
			return (
				typeof payload.action === "string" &&
				typeof payload.metadataId === "string" &&
				typeof payload.mediaFileId === "string" &&
				(payload.duration === undefined || typeof payload.duration === "number")
			);
		default:
			return false;
	}
}

function isOptionalNonNegativeInteger(value: unknown): boolean {
	return value === undefined || (typeof value === "number" && Number.isInteger(value) && value >= 0);
}

function isQueuedOperation(value: unknown): value is QueuedOperation {
	if (!isRecord(value)) return false;
	return (
		typeof value.id === "string" &&
		typeof value.key === "string" &&
		typeof value.owner === "string" &&
		typeof value.queuedAt === "number" &&
		typeof value.kind === "string" &&
		OPERATION_KINDS.has(value.kind) &&
		isValidPayload(value.kind, value.payload) &&
		isOptionalNonNegativeInteger(value.attempts) &&
		isOptionalNonNegativeInteger(value.lastStatus)
	);
}

/** Parses the stored outbox; a corrupt store reads as empty and is overwritten on the next write. */
export function parseOutbox(raw: string | undefined): QueuedOperation[] {
	if (raw === undefined) return [];
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return [];
	}
	if (!Array.isArray(parsed)) return [];
	return parsed.filter((entry): entry is QueuedOperation => isQueuedOperation(entry));
}

export function serializeOutbox(operations: readonly QueuedOperation[]): string {
	return JSON.stringify(operations);
}

/**
 * HTTP verdicts under which a queued mutation must survive for a later replay even
 * though the SDK does not retry them in-line: an expired session (401, replayed after
 * re-authentication), a conflict (409), and a locked resource (423).
 */
const KEEP_QUEUED_STATUSES: ReadonlySet<number> = new Set([401, 409, 423]);

/**
 * Server conflict codes that repeating the same write cannot resolve: the title
 * is already in the playlist, or the playlist holds its maximum. Other conflicts
 * (a concurrent edit, spare stream capacity) may clear and get a bounded replay.
 */
const DEFINITIVE_CONFLICT_CODES: ReadonlySet<string> = new Set([ERROR_CODES.playlistsItemDuplicate, ERROR_CODES.playlistsItemLimitReached]);

/** How many transient conflicts one operation may survive before it is dropped with a visible signal. */
export const MAX_QUEUED_CONFLICT_ATTEMPTS = 3;

function isDefinitiveConflict(error: ReelVaultError): boolean {
	return error.status === 409 && error.code !== undefined && DEFINITIVE_CONFLICT_CODES.has(error.code);
}

/** A conflict that a later replay may resolve, as opposed to a definitive refusal above. */
export function isConflictMutationError(error: unknown): error is ReelVaultError {
	return error instanceof ReelVaultError && error.status === 409 && !isDefinitiveConflict(error);
}

/**
 * Whether a failed mutation is worth replaying later: connection failures, timeouts,
 * retryable server answers (408/425/429/5xx) and the keep-queued verdicts above are
 * transient; any other server verdict (403/404/422, …) and a definitive conflict code
 * will not change on replay.
 */
export function isTransientMutationError(error: unknown): boolean {
	if (error instanceof NetworkError || error instanceof TimeoutError) return true;
	if (error instanceof ReelVaultError) {
		if (error.status === 409) return !isDefinitiveConflict(error);
		return KEEP_QUEUED_STATUSES.has(error.status) || error.retryable;
	}
	if (error instanceof ReelVaultValidationError) return false;
	return true;
}

/**
 * Runs a mutation; on a transient failure the operation is queued for replay instead
 * of surfacing an error, so the caller's optimistic state stands. Definitive failures throw.
 */
export async function attemptWithOutbox<T>(run: () => Promise<T>, enqueue: (() => Promise<void>) | undefined): Promise<T | undefined> {
	try {
		return await run();
	} catch (error: unknown) {
		if (enqueue !== undefined && isTransientMutationError(error)) {
			await enqueue();
			return undefined;
		}
		throw error;
	}
}

const OUTBOX_STORAGE_KEY = "mutation-outbox.v1";

export interface MutationOutboxOptions {
	now?: () => number;
	createId?: () => string;
}

export interface FlushResult {
	flushed: number;
	remaining: number;
}

async function settled(task: Promise<unknown>): Promise<void> {
	try {
		await task;
	} catch {
		// A store failure surfaces on the operation that caused it; the chain must not stall on it.
	}
}

function withIdAndTime(input: QueuedOperationInput, id: string, queuedAt: number): QueuedOperation {
	return withEnvelope(input, { id, queuedAt });
}

/**
 * The persistent queue of idempotent mutations that could not reach the server.
 * One entry per owner and key (last write wins), replayed in queued order by `flush`.
 */
export class MutationOutbox {
	private operations: QueuedOperation[] | undefined;
	private loadPromise: Promise<QueuedOperation[]> | undefined;
	private writeChain: Promise<void> = Promise.resolve();
	private readonly flushFlights = new Map<string, Promise<FlushResult>>();
	private readonly now: () => number;
	private readonly createId: () => string;

	private readonly store: PersistentStore;

	constructor(store: PersistentStore, options: MutationOutboxOptions = {}) {
		this.store = store;
		this.now = options.now ?? Date.now;
		this.createId = options.createId ?? safeUuid;
	}

	private async loadFromStore(): Promise<QueuedOperation[]> {
		try {
			return parseOutbox(await this.store.get(OUTBOX_STORAGE_KEY));
		} catch {
			return [];
		}
	}

	private async load(): Promise<QueuedOperation[]> {
		if (this.operations !== undefined) return this.operations;
		this.loadPromise ??= this.loadFromStore();
		this.operations = await this.loadPromise;
		return this.operations;
	}

	private mutate(update: (operations: QueuedOperation[]) => QueuedOperation[]): Promise<QueuedOperation[]> {
		const write = (async () => {
			await settled(this.writeChain);
			const next = update(await this.load());
			this.operations = next;
			await this.store.set(OUTBOX_STORAGE_KEY, serializeOutbox(next));
			return next;
		})();
		this.writeChain = settled(write);
		return write;
	}

	async peek(): Promise<QueuedOperation[]> {
		const operations = await this.load();
		return operations.toSorted((a, b) => a.queuedAt - b.queuedAt);
	}

	async enqueue(input: QueuedOperationInput): Promise<QueuedOperation> {
		const operation = withIdAndTime(input, this.createId(), this.now());
		await this.mutate((operations) => {
			// Coalescing is per (owner, key): the same title under another profile is a
			// separate queued intention and must not replace or merge into this one.
			const existing = operations.find((entry) => entry.owner === operation.owner && entry.key === operation.key);
			const merged =
				existing?.kind === "playback-progress" && operation.kind === "playback-progress"
					? { ...operation, payload: mergePlaybackProgress(existing.payload, operation.payload) }
					: operation;
			return [...operations.filter((entry) => !(entry.owner === operation.owner && entry.key === operation.key)), merged];
		});
		return operation;
	}

	enqueueProgress(payload: PlaybackProgressOperationPayload, owner: string): Promise<QueuedOperation> {
		return this.enqueue({
			key: playbackProgressOperationKey(payload.mediaFileId),
			owner,
			kind: "playback-progress",
			payload,
		});
	}

	private async removeIfUnchanged(operationId: string): Promise<void> {
		await this.mutate((operations) => operations.filter((entry) => entry.id !== operationId));
	}

	/**
	 * Counts one conflict replay against the operation and records its status.
	 * Returns the new count, or undefined when a newer write replaced the
	 * operation while it was in flight.
	 */
	async recordAttempt(operationId: string, status: number): Promise<number | undefined> {
		let attempts: number | undefined;
		await this.mutate((operations) =>
			operations.map((entry) => {
				if (entry.id !== operationId) return entry;
				attempts = (entry.attempts ?? 0) + 1;
				return { ...entry, attempts, lastStatus: status };
			}),
		);
		return attempts;
	}

	/**
	 * Replays the owner's queued operations in order. A failed operation stops the
	 * flush and stays queued; a concurrent call for the same owner joins that
	 * owner's flight, while another owner's call starts its own. When
	 * `isOwnerStillCurrent` reports the active identity has moved on, the flush
	 * stops before the next operation so nothing replays under a new identity.
	 * An entry replaced by a newer write while it was in flight is kept for the
	 * next flush.
	 */
	flush(handler: (operation: QueuedOperation) => Promise<void>, owner: string, isOwnerStillCurrent?: () => boolean): Promise<FlushResult> {
		const existing = this.flushFlights.get(owner);
		if (existing !== undefined) return existing;
		const flight = (async (): Promise<FlushResult> => {
			try {
				return await this.runFlush(handler, owner, isOwnerStillCurrent);
			} finally {
				this.flushFlights.delete(owner);
			}
		})();
		this.flushFlights.set(owner, flight);
		return flight;
	}

	private async runFlush(
		handler: (operation: QueuedOperation) => Promise<void>,
		owner: string,
		isOwnerStillCurrent?: () => boolean,
	): Promise<FlushResult> {
		let flushed = 0;
		const snapshot = (await this.peek()).filter((operation) => operation.owner === owner);
		for (const operation of snapshot) {
			const current = (await this.peek()).find((entry) => entry.id === operation.id);
			if (current === undefined) continue;
			if (isOwnerStillCurrent !== undefined && !isOwnerStillCurrent()) break;
			try {
				await handler(current);
			} catch {
				break;
			}
			// A newer write for the same owner and key landed while this one was in flight; it stays queued.
			const latest = (await this.peek()).find((entry) => entry.owner === current.owner && entry.key === current.key);
			if (latest?.id === current.id) {
				await this.removeIfUnchanged(current.id);
				flushed += 1;
			}
		}
		const remaining = (await this.peek()).filter((operation) => operation.owner === owner).length;
		return { flushed, remaining };
	}
}
