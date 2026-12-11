import { Directory, File, Paths } from "expo-file-system";
import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { reelvault, sessionController } from "@/common/api/runtime";
import { noop } from "@/common/lib/noop";
import { type OfflineCopy, parseOfflineIndex, serializeOfflineIndex, withOfflineCopy, withoutOfflineCopy } from "./offline-index";

const OFFLINE_DIRECTORY = new Directory(Paths.document, "offline");
const OFFLINE_INDEX_KEY = "offline.copies.v1";
const indexStore = new LocalKvPersistentStore();
let pendingIndexWrite: Promise<void> = Promise.resolve();

export const OFFLINE_COPIES_QUERY_KEY = ["offline-copies"] as const;

export function offlineFileFor(jobId: string): File {
	return new File(OFFLINE_DIRECTORY, `${jobId}.mp4`);
}

export function isSavedOffline(jobId: string): boolean {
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
		const current = parseOfflineIndex(await indexStore.get(OFFLINE_INDEX_KEY));
		await indexStore.set(OFFLINE_INDEX_KEY, serializeOfflineIndex(update(current)));
	})();
	pendingIndexWrite = settled(write);
	return write;
}

export async function listOfflineCopies(): Promise<OfflineCopy[]> {
	await pendingIndexWrite;
	const copies = parseOfflineIndex(await indexStore.get(OFFLINE_INDEX_KEY));
	return copies.filter((copy) => isSavedOffline(copy.jobId));
}

export async function saveJobOffline(copy: OfflineCopy): Promise<File> {
	if (!OFFLINE_DIRECTORY.exists) OFFLINE_DIRECTORY.create({ intermediates: true, idempotent: true });
	const cookie = sessionController.getCookieHeader();
	const downloaded = await File.downloadFileAsync(reelvault.downloads.getFileUrl(copy.jobId), OFFLINE_DIRECTORY, {
		headers: cookie !== undefined ? { Cookie: cookie } : {},
	});
	const target = offlineFileFor(copy.jobId);
	if (target.exists) target.delete();
	await downloaded.move(target);
	await updateOfflineIndex((copies) => withOfflineCopy(copies, copy));
	return target;
}

export async function removeOfflineCopy(jobId: string): Promise<void> {
	const file = offlineFileFor(jobId);
	if (file.exists) file.delete();
	await updateOfflineIndex((copies) => withoutOfflineCopy(copies, jobId));
}
