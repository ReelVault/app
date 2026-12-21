import { Directory, File, Paths } from "expo-file-system";

import { UpdateError } from "./errors";
import { hasEnoughSpace, isDownloadedFileValid, normalizeSha256Digest } from "./policy";
import type { AppRelease } from "./release";

const UPDATE_DIRECTORY = new Directory(Paths.cache, "app-updates");
const SAFE_FILENAME = /[^a-zA-Z0-9._-]/g;

interface DownloadProgress {
	bytesWritten: number;
	totalBytes: number;
}

interface DownloadUpdateOptions {
	onProgress?: (progress: DownloadProgress) => void;
	signal?: AbortSignal;
}

function safeFileName(name: string): string {
	return name.replace(SAFE_FILENAME, "_");
}

function updateFileName(release: AppRelease): string {
	return safeFileName(release.apkName ?? `ReelVault-${release.version}.apk`);
}

function updateFileFor(release: AppRelease): File {
	return new File(UPDATE_DIRECTORY, updateFileName(release));
}

export function existingUpdateFile(release: AppRelease): File | undefined {
	const file = updateFileFor(release);
	if (!file.exists) return undefined;
	return isDownloadedFileValid(file.size, release.apkSize) ? file : undefined;
}

function removeOtherUpdateFiles(keep: File): void {
	if (!UPDATE_DIRECTORY.exists) return;
	for (const entry of UPDATE_DIRECTORY.list()) {
		if (entry instanceof File && entry.uri !== keep.uri) entry.delete();
	}
}

export function clearDownloadedUpdates(): void {
	if (!UPDATE_DIRECTORY.exists) return;
	for (const entry of UPDATE_DIRECTORY.list()) {
		if (entry instanceof File) entry.delete();
	}
}

export async function downloadUpdateAsync(release: AppRelease, options: DownloadUpdateOptions = {}): Promise<File> {
	if (release.apkUrl === undefined) throw new UpdateError("download", "Release has no APK");
	if (!hasEnoughSpace(Paths.availableDiskSpace, release.apkSize)) {
		throw new UpdateError("storage", "Not enough free space for the update");
	}
	if (!UPDATE_DIRECTORY.exists) UPDATE_DIRECTORY.create({ intermediates: true, idempotent: true });

	const target = updateFileFor(release);
	if (target.exists) target.delete();

	try {
		const downloaded = await File.downloadFileAsync(release.apkUrl, target, {
			idempotent: true,
			...(options.signal === undefined ? {} : { signal: options.signal }),
			...(options.onProgress === undefined
				? {}
				: {
						onProgress: (progress) => {
							options.onProgress?.({ bytesWritten: progress.bytesWritten, totalBytes: progress.totalBytes });
						},
					}),
		});
		if (!isDownloadedFileValid(downloaded.size, release.apkSize)) {
			downloaded.delete();
			throw new UpdateError("download", "Downloaded APK has an unexpected size");
		}
		removeOtherUpdateFiles(downloaded);
		return downloaded;
	} catch (error) {
		if (target.exists) target.delete();
		if (error instanceof UpdateError) throw error;
		if (options.signal?.aborted === true) throw error;
		throw new UpdateError("download", error instanceof Error ? error.message : "Could not download the update");
	}
}

export interface VerifiedApkDigest {
	uri: string;
	size: number;
	digest: string;
}

export async function verifyUpdateAsync(file: File, release: AppRelease, verified?: VerifiedApkDigest): Promise<string> {
	const expected = normalizeSha256Digest(release.apkDigest);
	if (expected === undefined) {
		file.delete();
		throw new UpdateError("verify", "Release has no usable SHA-256 digest, so the APK cannot be verified");
	}
	let actual: string;
	try {
		// Reuse is safe only for the same file path+size: nothing writes to the downloaded APK between phases, so its digest cannot change.
		actual =
			verified !== undefined && verified.uri === file.uri && verified.size === file.size ? verified.digest : await file.digest("SHA-256");
	} catch (error) {
		throw new UpdateError("verify", error instanceof Error ? error.message : "Could not verify the downloaded APK");
	}
	if (actual.toLowerCase() !== expected) {
		file.delete();
		throw new UpdateError("verify", "Downloaded APK failed checksum verification");
	}
	return actual;
}
