export interface OfflineCopy {
	jobId: string;
	title: string;
	quality: string;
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
		typeof value.quality === "string"
	);
}

export function parseOfflineIndex(raw: string | undefined): OfflineCopy[] {
	if (raw === undefined) return [];
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return [];
	}
	if (!Array.isArray(parsed)) return [];
	return parsed.filter((entry): entry is OfflineCopy => isOfflineCopy(entry));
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
 * Files in the offline directory that nothing owns. A saved file is kept while its job is
 * indexed; a temp or replaced file is kept while its job downloads, and a replaced file also
 * survives for an indexed job whose saved file is gone (a replace interrupted mid-flight),
 * so the last good copy is never swept before it can be restored or superseded.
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
		kept.add(temporaryOfflineFileName(jobId));
		kept.add(replacedOfflineFileName(jobId));
	}
	return fileNames.filter((name) => !kept.has(name));
}
