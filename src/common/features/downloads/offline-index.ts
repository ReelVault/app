export interface OfflineCopy {
	jobId: string;
	title: string;
	quality: string;
	/** The media file the copy was downloaded from; absent on copies saved before it was recorded. */
	mediaFileId?: string | undefined;
	/** The outbox owner (server URL and profile) that saved the copy; absent on copies saved before it was recorded. */
	owner?: string | undefined;
}

function isOfflineCopy(value: unknown): value is OfflineCopy {
	return (
		typeof value === "object" &&
		value !== null &&
		"jobId" in value &&
		typeof value.jobId === "string" &&
		"title" in value &&
		typeof value.title === "string" &&
		"quality" in value &&
		typeof value.quality === "string" &&
		(!("mediaFileId" in value) || value.mediaFileId === undefined || typeof value.mediaFileId === "string") &&
		(!("owner" in value) || value.owner === undefined || typeof value.owner === "string")
	);
}

export interface ParsedOfflineIndex {
	copies: OfflineCopy[];
	corrupt: boolean;
}

/**
 * Parses the stored index, flagging anything that was stored but does not parse back
 * cleanly: unreadable JSON, a non-array value, or an array holding entries that are
 * not complete copies. A missing index is empty, not corrupt.
 */
export function parseOfflineIndex(raw: string | undefined): ParsedOfflineIndex {
	if (raw === undefined) return { copies: [], corrupt: false };
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { copies: [], corrupt: true };
	}
	if (!Array.isArray(parsed)) return { copies: [], corrupt: true };
	const copies = parsed.filter((entry): entry is OfflineCopy => isOfflineCopy(entry));
	return { copies, corrupt: copies.length !== parsed.length };
}

export function serializeOfflineIndex(copies: readonly OfflineCopy[]): string {
	return JSON.stringify(copies);
}

export function withOfflineCopy(copies: readonly OfflineCopy[], copy: OfflineCopy): OfflineCopy[] {
	return [...copies.filter((entry) => entry.jobId !== copy.jobId), copy];
}

export function withoutOfflineCopy(copies: readonly OfflineCopy[], jobId: string): OfflineCopy[] {
	return copies.filter((entry) => entry.jobId !== jobId);
}

/**
 * The copies one identity may list and play: its own, plus copies saved before the owner
 * was recorded - there is no better attribution for those, and the offline player already
 * falls back to the active identity for their progress writes. A copy owned by another
 * server or profile stays on disk but is invisible here.
 */
export function ownedOfflineCopies(copies: readonly OfflineCopy[], owner: string): OfflineCopy[] {
	return copies.filter((entry) => entry.owner === undefined || entry.owner === owner);
}

export function offlineFileName(jobId: string): string {
	return `${jobId}.mp4`;
}

export function temporaryOfflineFileName(jobId: string): string {
	return `.tmp-${jobId}.mp4`;
}

export function replacedOfflineFileName(jobId: string): string {
	return `.old-${jobId}.mp4`;
}

/**
 * Indexed copies whose saved file is gone while the replaced copy survived — the process died
 * between moving the old copy aside and landing the new one. A copy still downloading is left
 * alone: its replace is in flight, not interrupted.
 */
export function offlineRecoveryJobIds(
	fileNames: readonly string[],
	copies: readonly OfflineCopy[],
	inFlightJobIds: ReadonlySet<string>,
): string[] {
	const present = new Set(fileNames);
	return copies
		.filter(
			(copy) =>
				!(inFlightJobIds.has(copy.jobId) || present.has(offlineFileName(copy.jobId))) && present.has(replacedOfflineFileName(copy.jobId)),
		)
		.map((copy) => copy.jobId);
}

/**
 * A job id from a deep link must name a single file inside the offline directory:
 * separators and traversal segments never reach the file constructor.
 */
export function isSafeOfflineJobId(jobId: string): boolean {
	return jobId.length > 0 && jobId !== "." && jobId !== ".." && !jobId.includes("/") && !jobId.includes("\\") && !jobId.includes("\0");
}

export function offlinePositionKey(jobId: string): string {
	return `offline-player.position.${jobId}`;
}

const OFFLINE_FILE_EXTENSION = ".mp4";

/**
 * The job id an offline file name belongs to — the inverse of the three name builders
 * above — or undefined for a name none of them produces. Lets orphan cleanup clear the
 * playback position of the copy it removes, so a later re-save does not resurrect it.
 */
export function offlineJobIdFromFileName(fileName: string): string | undefined {
	if (!fileName.endsWith(OFFLINE_FILE_EXTENSION)) return undefined;
	const withoutExtension = fileName.slice(0, -OFFLINE_FILE_EXTENSION.length);
	let jobId = withoutExtension;
	if (jobId.startsWith(".tmp-")) jobId = jobId.slice(".tmp-".length);
	else if (jobId.startsWith(".old-")) jobId = jobId.slice(".old-".length);
	return isSafeOfflineJobId(jobId) ? jobId : undefined;
}

export function parseOfflinePosition(raw: string | undefined): number | undefined {
	if (raw === undefined) return undefined;
	const seconds = Number(raw);
	return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/** The position to resume from, or zero for a missing, finished or invalid one. */
export function restoreOfflinePosition(saved: number | undefined, durationSeconds: number): number {
	if (saved === undefined || !Number.isFinite(saved) || saved <= 0) return 0;
	if (durationSeconds > 0 && saved >= durationSeconds) return 0;
	return saved;
}

/**
 * Files in the offline directory that nothing owns. A saved file is kept while its job is
 * indexed; a temp or replaced file is kept while its job downloads, and a replaced file also
 * survives for an indexed job whose saved file is gone (a replace interrupted mid-flight),
 * so the last good copy is never swept before it can be restored or superseded. A running
 * download also keeps its saved file: the download lands it before the index records it,
 * and a sweep in that window would delete a completed copy.
 */
export function orphanedOfflineFileNames(
	fileNames: readonly string[],
	copies: readonly OfflineCopy[],
	inFlightJobIds: ReadonlySet<string>,
): string[] {
	const present = new Set(fileNames);
	const kept = new Set<string>();
	for (const copy of copies) {
		kept.add(offlineFileName(copy.jobId));
		if (!present.has(offlineFileName(copy.jobId))) kept.add(replacedOfflineFileName(copy.jobId));
	}
	for (const jobId of inFlightJobIds) {
		kept.add(offlineFileName(jobId));
		kept.add(temporaryOfflineFileName(jobId));
		kept.add(replacedOfflineFileName(jobId));
	}
	return fileNames.filter((name) => !kept.has(name));
}
