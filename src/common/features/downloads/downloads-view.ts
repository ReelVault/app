import { NetworkError, TimeoutError } from "@reelvault/sdk/client";

type DownloadsView = "saved-copies" | "saved-loading" | "error" | "list";

interface DownloadsViewInput {
	online: boolean;
	queryFailed: boolean;
	failure: unknown;
	copyCount: number;
	copiesLoading: boolean;
}

function isUnreachable(failure: unknown): boolean {
	return failure instanceof NetworkError || failure instanceof TimeoutError;
}

/** Job ids that have a saved offline copy (index entry with its file), the set the downloads screen reads as "saved". */
export function savedJobIds(copies: ReadonlyArray<{ jobId: string }>): Set<string> {
	return new Set(copies.map((copy) => copy.jobId));
}

export function downloadsView({ online, queryFailed, failure, copyCount, copiesLoading }: DownloadsViewInput): DownloadsView {
	const unreachable = !online || (queryFailed && isUnreachable(failure));
	if (unreachable && copiesLoading) return "saved-loading";
	if (unreachable) return copyCount > 0 ? "saved-copies" : "list";
	return queryFailed ? "error" : "list";
}
