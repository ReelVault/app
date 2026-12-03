import { Directory, File, Paths } from "expo-file-system";
import { reelvault, sessionController } from "@/client/runtime";

const OFFLINE_DIRECTORY = new Directory(Paths.document, "offline");

export function offlineFileFor(jobId: string): File {
	return new File(OFFLINE_DIRECTORY, `${jobId}.mp4`);
}

export function isSavedOffline(jobId: string): boolean {
	return offlineFileFor(jobId).exists;
}

export async function saveJobOffline(jobId: string): Promise<File> {
	if (!OFFLINE_DIRECTORY.exists) OFFLINE_DIRECTORY.create({ intermediates: true, idempotent: true });
	const cookie = sessionController.getCookieHeader();
	const downloaded = await File.downloadFileAsync(reelvault.downloads.getFileUrl(jobId), OFFLINE_DIRECTORY, {
		headers: cookie !== undefined ? { Cookie: cookie } : {},
	});
	const target = offlineFileFor(jobId);
	if (target.exists) target.delete();
	await downloaded.move(target);
	return target;
}

export function removeOfflineCopy(jobId: string): void {
	const file = offlineFileFor(jobId);
	if (file.exists) file.delete();
}
