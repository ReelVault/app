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
