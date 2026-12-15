import type { UpdatePlaybackProgress } from "@reelvault/sdk/common";
import { isTransientMutationError, type PlaybackProgressOperationPayload } from "@/common/api/mutation-outbox";
import { noop } from "@/common/lib/noop";

export interface MarkWatchedDeps {
	bulkCreateWatchedHistory: (ids: string[]) => Promise<unknown>;
	queueWatched: (ids: string[], owner: string) => Promise<unknown>;
	currentOutboxOwner: () => string;
	isTransientMutationError?: (error: unknown) => boolean;
}

/**
 * Marks one file watched through the watched-history operation, which the server
 * settles as a completed progress row plus a play record. A transient failure queues
 * the watched operation for replay under the owner snapshotted before the attempt;
 * a definitive refusal is dropped, like a progress save.
 */
export async function markWatchedWithOutbox(deps: MarkWatchedDeps, mediaFileId: string): Promise<void> {
	const owner = deps.currentOutboxOwner();
	try {
		await deps.bulkCreateWatchedHistory([mediaFileId]);
	} catch (error: unknown) {
		const isTransient = deps.isTransientMutationError ?? isTransientMutationError;
		if (isTransient(error)) {
			try {
				await deps.queueWatched([mediaFileId], owner);
			} catch {
				noop();
			}
		}
	}
}

export type PlaybackProgressBody = UpdatePlaybackProgress;

export interface SavePlaybackProgressDeps {
	updatePlaybackProgress: (mediaFileId: string, body: PlaybackProgressBody) => Promise<void>;
	queuePlaybackProgress: (payload: PlaybackProgressOperationPayload, owner: string) => Promise<unknown>;
	currentOutboxOwner: () => string;
	isTransientMutationError?: (error: unknown) => boolean;
}

/**
 * Best-effort progress save: a transient failure queues the furthest position
 * for replay on reconnect; a definitive refusal is dropped.
 */
export async function savePlaybackProgressWithOutbox(
	deps: SavePlaybackProgressDeps,
	mediaFileId: string,
	body: PlaybackProgressBody,
): Promise<void> {
	// Snapshot the owner before the attempt, like useAppMutation: a switch while the
	// request is in flight must not queue this profile's progress under the new one.
	const owner = deps.currentOutboxOwner();
	try {
		await deps.updatePlaybackProgress(mediaFileId, body);
	} catch (error: unknown) {
		const isTransient = deps.isTransientMutationError ?? isTransientMutationError;
		if (isTransient(error) && typeof body.position === "number") {
			const payload: PlaybackProgressOperationPayload = { mediaFileId, position: body.position };
			if (body.audioStreamIndex !== undefined && body.audioStreamIndex !== null) payload.audioStreamIndex = body.audioStreamIndex;
			if (body.subtitleId !== undefined) payload.subtitleId = body.subtitleId;
			try {
				await deps.queuePlaybackProgress(payload, owner);
			} catch {
				noop();
			}
		}
	}
}
