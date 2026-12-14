import { onlineManager } from "@tanstack/react-query";
import { detach } from "@/common/lib/detach";
import { LocalKvPersistentStore } from "./local-kv";
import {
	isTransientMutationError,
	MutationOutbox,
	type PlaybackProgressOperationPayload,
	type QueuedOperation,
	type QueuedOperationDraft,
	withOwner,
} from "./mutation-outbox";
import { queryClient } from "./queries/query-client";
import { queryKeys } from "./queries/query-keys";
import { reelvault, sessionController } from "./runtime";

const mutationOutbox = new MutationOutbox(new LocalKvPersistentStore());

/** The server and profile an operation belongs to; a switch must not replay another identity's writes. */
export function currentOutboxOwner(): string {
	return `${sessionController.serverUrl ?? ""}#${sessionController.currentProfileId ?? ""}`;
}

export function enqueueOperation(draft: QueuedOperationDraft, owner: string = currentOutboxOwner()): Promise<QueuedOperation> {
	return mutationOutbox.enqueue(withOwner(draft, owner));
}

export function queuePlaybackProgress(
	payload: PlaybackProgressOperationPayload,
	owner: string = currentOutboxOwner(),
): Promise<QueuedOperation> {
	return mutationOutbox.enqueueProgress(payload, owner);
}

async function executeOperation(operation: QueuedOperation): Promise<void> {
	switch (operation.kind) {
		case "watchlist": {
			const { metadataId, inDefaultList } = operation.payload;
			if (inDefaultList) await reelvault.playlists.addToDefaultList(metadataId);
			else await reelvault.playlists.deleteFromDefaultList(metadataId);
			return;
		}
		case "rating": {
			const { metadataId, rating } = operation.payload;
			if (rating === null) await reelvault.me.deleteRating(metadataId);
			else await reelvault.me.rate(metadataId, { rating });
			return;
		}
		case "watched":
			if (operation.payload.watched) await reelvault.me.bulkCreateWatchedHistory(operation.payload.ids);
			else await reelvault.me.bulkDeleteWatchedHistory(operation.payload.ids);
			return;
		case "playback-progress": {
			const { mediaFileId, audioStreamIndex, subtitleId } = operation.payload;
			const body: { position: number; audioStreamIndex?: number; subtitleId?: string | null } = {
				position: operation.payload.position,
			};
			if (audioStreamIndex !== undefined) body.audioStreamIndex = audioStreamIndex;
			if (subtitleId !== undefined) body.subtitleId = subtitleId;
			await reelvault.me.updatePlaybackProgress(mediaFileId, body);
			return;
		}
		case "continue-watching": {
			const { action, metadataId, mediaFileId, duration } = operation.payload;
			switch (action) {
				case "dismiss":
					await reelvault.me.updateContinueWatchingState(metadataId, { dismissed: true });
					return;
				case "restore":
					await reelvault.me.updateContinueWatchingState(metadataId, { dismissed: false });
					return;
				case "reset":
					await reelvault.me.resetPlaybackProgress(mediaFileId);
					return;
				case "watched":
					await reelvault.me.updatePlaybackProgress(mediaFileId, {
						position: duration > 0 ? duration : Number.MAX_SAFE_INTEGER,
					});
					return;
				default:
					return;
			}
		}
		default:
			return;
	}
}

function invalidateForOperation(operation: QueuedOperation): void {
	switch (operation.kind) {
		case "watchlist":
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(operation.payload.metadataId), exact: true }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.watchlist }));
			return;
		case "rating":
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.details(operation.payload.metadataId), "progress"] }));
			return;
		case "watched":
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			return;
		case "playback-progress":
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			return;
		case "continue-watching":
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(operation.payload.metadataId) }));
			return;
		default:
			return;
	}
}

/**
 * Replays the queued mutations of the active identity. A definitive server refusal
 * drops its operation (replaying it cannot succeed); a transient failure keeps the
 * queue intact for the next reconnect.
 */
export function flushMutationOutbox(): Promise<{ flushed: number; remaining: number }> {
	const owner = currentOutboxOwner();
	return mutationOutbox.flush(
		async (operation) => {
			try {
				await executeOperation(operation);
			} catch (error: unknown) {
				if (!isTransientMutationError(error)) {
					console.warn("Dropping queued mutation the server refused", error);
					return;
				}
				throw error;
			}
			invalidateForOperation(operation);
		},
		owner,
		// Re-check the active identity before every operation: a profile or server
		// switch mid-replay must leave the rest queued instead of writing the
		// snapshot owner's operations under the new identity.
		() => currentOutboxOwner() === owner,
	);
}

/** Flushes on subscription (app start) and whenever connectivity returns; returns the unsubscribe. */
export function subscribeMutationOutboxReconnect(): () => void {
	if (onlineManager.isOnline()) detach(flushMutationOutbox());
	return onlineManager.subscribe((online) => {
		if (online) detach(flushMutationOutbox());
	});
}
