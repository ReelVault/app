import { type ReelVaultClient, ReelVaultError, type RequestOptions } from "@reelvault/sdk/client";
import { onlineManager } from "@tanstack/react-query";
import { chunkWatchableFileIds, fetchWatchableFileIds } from "@/common/features/details/watchable-files";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";
import { LocalKvPersistentStore } from "./local-kv";
import {
	isConflictMutationError,
	isTransientMutationError,
	MAX_QUEUED_CONFLICT_ATTEMPTS,
	MutationOutbox,
	type PlaybackProgressOperationPayload,
	type QueuedOperation,
	type QueuedOperationDraft,
	watchedOperationKey,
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

export function queueWatched(ids: string[], owner: string = currentOutboxOwner()): Promise<QueuedOperation> {
	return enqueueOperation({ key: watchedOperationKey(ids), kind: "watched", payload: { ids, watched: true } }, owner);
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
		case "watched": {
			const watched = operation.payload.watched;
			const ids = operation.payload.ids ?? (await fetchWatchableFileIds(operation.payload.metadataId ?? "", client));
			if (ids.length === 0) return;
			await Promise.all(
				chunkWatchableFileIds(ids).map(async (chunk) => {
					if (watched) await client.me.bulkCreateWatchedHistory(chunk, requestOptions);
					else await client.me.bulkDeleteWatchedHistory(chunk, requestOptions);
				}),
			);
			return;
		}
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
			const { action, metadataId, mediaFileId } = operation.payload;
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
					await client.me.bulkCreateWatchedHistory([mediaFileId], requestOptions);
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
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.metadataStates }));
			return;
		case "rating":
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.details(operation.payload.metadataId), "progress"] }));
			return;
		case "watched": {
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.metadataStates }));
			// A whole-series replay names its title: refresh its details row and progress
			// (the watched toggle's own settle set), as the watchlist replay refreshes its row.
			// An ids-only replay (player completion, a movie toggle) carries no title, so the
			// whole details subtree must refresh instead.
			const watchedMetadataId = operation.payload.metadataId;
			if (watchedMetadataId !== undefined) {
				detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(watchedMetadataId), exact: true }));
				detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.details(watchedMetadataId), "progress"] }));
			} else {
				detach(queryClient.invalidateQueries({ queryKey: ["details"] }));
			}
			return;
		}
		case "playback-progress":
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			return;
		case "continue-watching":
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(operation.payload.metadataId) }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.metadataStates }));
			return;
		default:
			return;
	}
}

/** Drops a queued operation the server refused (or a poisoned conflict) and tells the user once. */
function discardOperation(operation: QueuedOperation, message: string, details: Record<string, unknown>): void {
	console.warn(message, { kind: operation.kind, key: operation.key, ...details });
	showToast(t().errorGeneric(), "error");
	invalidateForOperation(operation);
}

/**
 * Replays the queued mutations of the active identity. A definitive server refusal
 * (403/404/422, a definitive conflict code and other non-retryable verdicts) drops
 * its operation with a visible signal, because replaying it cannot succeed. A
 * transient conflict (409) is retried a bounded number of times before the same
 * drop, so one poisoned operation cannot block the rest of the queue forever; the
 * other keep-queued failures (401/423, 408/425/429/5xx, network, timeout) stop the
 * flush and leave the queue intact for the next reconnect or re-authentication. An
 * identity change before the error is classified also keeps it — the operation
 * belongs to the previous owner, and a 401 revocation clears that owner's jar
 * before its listeners are notified.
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
						discardOperation(operation, "Dropping queued mutation the server refused", {
							status: error instanceof ReelVaultError ? error.status : undefined,
							code: error instanceof ReelVaultError ? error.code : undefined,
						});
						return;
					}
					if (isConflictMutationError(error)) {
						const attempts = await mutationOutbox.recordAttempt(operation.id, error.status);
						// A newer write replaced this operation mid-flight; it replays with a fresh count.
						if (attempts === undefined) return;
						if (attempts < MAX_QUEUED_CONFLICT_ATTEMPTS) throw error;
						discardOperation(operation, "Dropping queued mutation after repeated conflicts", {
							attempts,
							status: error.status,
						});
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
