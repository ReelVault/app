import type { ReelVaultClient, RequestOptions } from "@reelvault/sdk/client";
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
import { createOutboxClient, sessionController } from "./runtime";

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

async function executeOperation(operation: QueuedOperation, client: ReelVaultClient, signal: AbortSignal): Promise<void> {
	const requestOptions: RequestOptions = { signal };
	switch (operation.kind) {
		case "watchlist": {
			const { metadataId, inDefaultList } = operation.payload;
			if (inDefaultList) await client.playlists.addToDefaultList(metadataId, requestOptions);
			else await client.playlists.deleteFromDefaultList(metadataId, requestOptions);
			return;
		}
		case "rating": {
			const { metadataId, rating } = operation.payload;
			if (rating === null) await client.me.deleteRating(metadataId, requestOptions);
			else await client.me.rate(metadataId, { rating }, requestOptions);
			return;
		}
		case "watched":
			if (operation.payload.watched) await client.me.bulkCreateWatchedHistory(operation.payload.ids, requestOptions);
			else await client.me.bulkDeleteWatchedHistory(operation.payload.ids, requestOptions);
			return;
		case "playback-progress": {
			const { mediaFileId, audioStreamIndex, subtitleId } = operation.payload;
			const body: { position: number; audioStreamIndex?: number; subtitleId?: string | null } = {
				position: operation.payload.position,
			};
			if (audioStreamIndex !== undefined) body.audioStreamIndex = audioStreamIndex;
			if (subtitleId !== undefined) body.subtitleId = subtitleId;
			await client.me.updatePlaybackProgress(mediaFileId, body, requestOptions);
			return;
		}
		case "continue-watching": {
			const { action, metadataId, mediaFileId, duration } = operation.payload;
			switch (action) {
				case "dismiss":
					await client.me.updateContinueWatchingState(metadataId, { dismissed: true }, requestOptions);
					return;
				case "restore":
					await client.me.updateContinueWatchingState(metadataId, { dismissed: false }, requestOptions);
					return;
				case "reset":
					await client.me.resetPlaybackProgress(mediaFileId, undefined, requestOptions);
					return;
				case "watched":
					await client.me.updatePlaybackProgress(
						mediaFileId,
						{
							position: duration > 0 ? duration : Number.MAX_SAFE_INTEGER,
						},
						requestOptions,
					);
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
 * queue intact for the next reconnect. An identity change before the error is
 * classified also keeps it — the operation belongs to the previous owner, and a
 * 401 revocation clears that owner's jar before its listeners are notified.
 */
export function flushMutationOutbox(): Promise<{ flushed: number; remaining: number }> {
	const owner = currentOutboxOwner();
	const ownerServerUrl = owner.slice(0, owner.lastIndexOf("#"));
	const server = sessionController.listServers().find((entry) => entry.serverUrl === ownerServerUrl);
	const isOwnerCurrent = (): boolean => currentOutboxOwner() === owner;
	const client = server === undefined ? undefined : createOutboxClient(server.id, server.serverUrl, isOwnerCurrent);
	// Abort the in-flight operation as soon as the identity moves on: the SDK then stops
	// its Retry-After sleep instead of resending under the new identity, and the fetcher
	// guard refuses any attempt that races the notification.
	const controller = new AbortController();
	const unsubscribe = sessionController.subscribe(() => {
		if (!isOwnerCurrent()) controller.abort();
	});
	return mutationOutbox
		.flush(
			async (operation) => {
				if (client === undefined) throw new Error("Outbox owner server is no longer configured");
				try {
					await executeOperation(operation, client, controller.signal);
				} catch (error: unknown) {
					if (controller.signal.aborted || !isOwnerCurrent()) throw error;
					if (!isTransientMutationError(error)) {
						console.warn("Dropping queued mutation the server refused", error);
						return;
					}
					throw error;
				}
				if (isOwnerCurrent()) invalidateForOperation(operation);
			},
			owner,
			// Re-check the active identity before every operation: a profile or server
			// switch mid-replay must leave the rest queued instead of writing the
			// snapshot owner's operations under the new identity.
			isOwnerCurrent,
		)
		.finally(() => unsubscribe());
}

/** Flushes on subscription (app start) and whenever connectivity returns; returns the unsubscribe. */
export function subscribeMutationOutboxReconnect(): () => void {
	if (onlineManager.isOnline()) detach(flushMutationOutbox());
	return onlineManager.subscribe((online) => {
		if (online) detach(flushMutationOutbox());
	});
}
