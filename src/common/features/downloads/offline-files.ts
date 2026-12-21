import { Directory, File, Paths } from "expo-file-system";

import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { currentOutboxOwner } from "@/common/api/outbox-runtime";
import { reelvault, sessionController } from "@/common/api/runtime";
import { noop } from "@/common/lib/noop";

import {
	type OfflineCopy,
	offlineFileName,
	offlineJobIdFromFileName,
	offlinePositionKey,
	offlineRecoveryJobIds,
	orphanedOfflineFileNames,
	ownedOfflineCopies,
	parseOfflineIndex,
	parseOfflinePosition,
	replacedOfflineFileName,
	serializeOfflineIndex,
	temporaryOfflineFileName,
	withOfflineCopy,
	withoutOfflineCopy,
} from "./offline-index";
import { beginOfflineSave, endOfflineSave, offlineSaveCancelled, updateOfflineSaveProgress } from "./offline-save-jobs";

const OFFLINE_DIRECTORY = new Directory(Paths.document, "offline");
const OFFLINE_INDEX_KEY = "offline.copies.v1";
const indexStore = new LocalKvPersistentStore();
let pendingIndexWrite: Promise<void> = Promise.resolve();
const inFlightJobIds = new Set<string>();

export const OFFLINE_COPIES_QUERY_KEY = ["offline-copies"] as const;

export function offlineFileFor(jobId: string): File {
	return new File(OFFLINE_DIRECTORY, offlineFileName(jobId));
}

function temporaryFileFor(jobId: string): File {
	return new File(OFFLINE_DIRECTORY, temporaryOfflineFileName(jobId));
}

function replacedFileFor(jobId: string): File {
	return new File(OFFLINE_DIRECTORY, replacedOfflineFileName(jobId));
}

function deleteIfPresent(file: File): void {
	try {
		if (file.exists) file.delete();
	} catch {
		noop();
	}
}

/**
 * Removes files no indexed copy or running download owns, e.g. from an interrupted save.
 * A removed file's playback position goes with it (indexed jobs keep theirs: their saved
 * file may still be there), so re-saving the job starts from the beginning.
 */
async function cleanupOrphanedFiles(copies: readonly OfflineCopy[]): Promise<void> {
	if (!OFFLINE_DIRECTORY.exists) return;
	let entries: Array<File | Directory>;
	try {
		entries = OFFLINE_DIRECTORY.list();
	} catch {
		noop();
		return;
	}
	const files = entries.filter((entry): entry is File => entry instanceof File);
	const orphaned = orphanedOfflineFileNames(
		files.map((file) => file.name),
		copies,
		inFlightJobIds,
	);
	for (const name of orphaned) {
		deleteIfPresent(new File(OFFLINE_DIRECTORY, name));
	}
	const indexedJobIds = new Set(copies.map((copy) => copy.jobId));
	const removedJobIds = new Set<string>();
	for (const name of orphaned) {
		const jobId = offlineJobIdFromFileName(name);
		if (jobId !== undefined && !indexedJobIds.has(jobId)) removedJobIds.add(jobId);
	}
	await Promise.all([...removedJobIds].map((jobId) => clearOfflinePosition(jobId)));
}

function isSavedOffline(jobId: string): boolean {
	return offlineFileFor(jobId).exists;
}

async function settled(task: Promise<void>): Promise<void> {
	try {
		await task;
	} catch {
		noop();
	}
}

function updateOfflineIndex(update: (copies: OfflineCopy[]) => OfflineCopy[]): Promise<void> {
	const write = (async () => {
		await settled(pendingIndexWrite);
		const current = parseOfflineIndex(await indexStore.get(OFFLINE_INDEX_KEY)).copies;
		await indexStore.set(OFFLINE_INDEX_KEY, serializeOfflineIndex(update(current)));
	})();
	pendingIndexWrite = settled(write);
	return write;
}

/** Restores the last good copy when a save was interrupted between moving it aside and landing the new file. */
async function restoreInterruptedReplacements(copies: readonly OfflineCopy[]): Promise<void> {
	if (!OFFLINE_DIRECTORY.exists) return;
	let entries: Array<File | Directory>;
	try {
		entries = OFFLINE_DIRECTORY.list();
	} catch {
		noop();
		return;
	}
	const fileNames = entries.filter((entry): entry is File => entry instanceof File).map((file) => file.name);
	await Promise.all(
		offlineRecoveryJobIds(fileNames, copies, inFlightJobIds).map(async (jobId) => {
			try {
				await replacedFileFor(jobId).move(offlineFileFor(jobId));
			} catch {
				noop();
			}
		}),
	);
}

export async function listOfflineCopies(): Promise<OfflineCopy[]> {
	await pendingIndexWrite;
	const parsed = parseOfflineIndex(await indexStore.get(OFFLINE_INDEX_KEY));
	// A corrupt index must not turn orphan cleanup into deleting every saved copy:
	// skip the restore and the sweep and report no copies until the next write
	// stores a clean index again. The files themselves stay on disk.
	if (parsed.corrupt) return [];
	const copies = parsed.copies;
	await restoreInterruptedReplacements(copies);
	await cleanupOrphanedFiles(copies);
	const visible = ownedOfflineCopies(copies, currentOutboxOwner());
	return visible.filter((copy) => isSavedOffline(copy.jobId));
}

export class OfflineSaveCancelledError extends Error {
	constructor() {
		super("Offline save cancelled");
		this.name = "OfflineSaveCancelledError";
	}
}

export class OfflineSaveAlreadyActiveError extends Error {
	constructor() {
		super("An offline save is already running for this job");
		this.name = "OfflineSaveAlreadyActiveError";
	}
}

export async function saveJobOffline(copy: OfflineCopy): Promise<File> {
	if (!OFFLINE_DIRECTORY.exists) OFFLINE_DIRECTORY.create({ intermediates: true, idempotent: true });
	const controller = new AbortController();
	if (!beginOfflineSave(copy.jobId, () => controller.abort())) throw new OfflineSaveAlreadyActiveError();
	inFlightJobIds.add(copy.jobId);
	// The download runs on the identity active at its start; if the user switches
	// server or profile mid-save, the landed file must not be indexed under the new identity.
	const identityAtStart = { serverUrl: sessionController.serverUrl, profileId: sessionController.currentProfileId };
	// Recorded with the copy so its playback progress is queued for the identity that
	// owns the media file, not whichever one is active when the copy is played.
	const ownerAtStart = currentOutboxOwner();
	const temporary = temporaryFileFor(copy.jobId);
	let downloadCompleted = false;
	try {
		deleteIfPresent(temporary);
		const cookie = sessionController.getCookieHeader();
		// Native download bypasses session-fetch; the URL is server-derived by the SDK from the
		// validated server origin, which the store refuses when it is non-local cleartext HTTP.
		const task = File.createDownloadTask(reelvault.downloads.getFileUrl(copy.jobId), temporary, {
			headers: cookie !== undefined ? { Cookie: cookie } : {},
			signal: controller.signal,
			onProgress: ({ bytesWritten, totalBytes }) => updateOfflineSaveProgress(copy.jobId, bytesWritten, totalBytes),
		});
		const downloaded = await task.downloadAsync();
		if (controller.signal.aborted || downloaded === null) throw new OfflineSaveCancelledError();
		downloadCompleted = true;
		const target = offlineFileFor(copy.jobId);
		const replaced = replacedFileFor(copy.jobId);
		// The working copy stays in place until the new download is ready to land.
		const hadTarget = target.exists;
		if (hadTarget) {
			deleteIfPresent(replaced);
			await target.move(replaced);
		}
		try {
			await downloaded.move(target);
		} catch (error) {
			if (hadTarget) {
				try {
					await replaced.move(target);
				} catch {
					noop();
				}
			}
			throw error;
		}
		// Index before dropping the old copy: if the index write fails, the previous copy is
		// still on disk instead of being deleted ahead of a recorded new one. The identity
		// is re-checked inside the serialized write: a server or profile switched
		// mid-download means this file belongs to the previous identity, so it is not
		// indexed under the new one.
		const identity = { changed: false };
		await updateOfflineIndex((copies) => {
			if (sessionController.serverUrl !== identityAtStart.serverUrl || sessionController.currentProfileId !== identityAtStart.profileId) {
				identity.changed = true;
				return copies;
			}
			return withOfflineCopy(copies, { ...copy, owner: ownerAtStart });
		});
		if (identity.changed) {
			deleteIfPresent(target);
			if (hadTarget) {
				try {
					await replaced.move(target);
				} catch {
					noop();
				}
			}
			throw new Error("Server or profile changed while the offline copy was downloading");
		}
		if (hadTarget) await clearOfflinePosition(copy.jobId);
		deleteIfPresent(replaced);
		return target;
	} catch (error) {
		if (offlineSaveCancelled(controller.signal.aborted, downloadCompleted)) throw new OfflineSaveCancelledError();
		throw error;
	} finally {
		deleteIfPresent(temporary);
		inFlightJobIds.delete(copy.jobId);
		endOfflineSave(copy.jobId);
	}
}

/** Local playback position of a saved copy; best-effort, a lost position only restarts playback. */
export async function loadOfflinePosition(jobId: string): Promise<number | undefined> {
	try {
		return parseOfflinePosition(await indexStore.get(offlinePositionKey(jobId)));
	} catch {
		return undefined;
	}
}

export async function saveOfflinePosition(jobId: string, seconds: number): Promise<void> {
	try {
		await indexStore.set(offlinePositionKey(jobId), String(seconds));
	} catch {
		noop();
	}
}

export async function clearOfflinePosition(jobId: string): Promise<void> {
	try {
		await indexStore.remove(offlinePositionKey(jobId));
	} catch {
		noop();
	}
}

export async function removeOfflineCopy(jobId: string): Promise<void> {
	deleteIfPresent(offlineFileFor(jobId));
	deleteIfPresent(temporaryFileFor(jobId));
	deleteIfPresent(replacedFileFor(jobId));
	await clearOfflinePosition(jobId);
	await updateOfflineIndex((copies) => withoutOfflineCopy(copies, jobId));
}
