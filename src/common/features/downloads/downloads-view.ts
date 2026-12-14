import { NetworkError, TimeoutError } from "@reelvault/sdk/client";

type DownloadsView = "saved-copies" | "saved-error" | "saved-loading" | "error" | "list";

interface DownloadsViewInput {
	online: boolean;
	queryFailed: boolean;
	failure: unknown;
	copyCount: number;
	copiesLoading: boolean;
	copiesFailed: boolean;
	jobCount: number;
}

interface DownloadsStaleErrorInput {
	queryFailed: boolean;
	jobCount: number;
	isFetchingNextPage: boolean;
}

interface DownloadsCopySectionsInput {
	view: DownloadsView;
	jobCount: number;
	orphanCopyCount: number;
	copiesFailed: boolean;
}

interface DownloadsCopySections {
	showOrphanCopies: boolean;
	showCopiesError: boolean;
	isEmpty: boolean;
}

function isUnreachable(failure: unknown): boolean {
	return failure instanceof NetworkError || failure instanceof TimeoutError;
}

/** Job ids that have a saved offline copy (index entry with its file), the set the downloads screen reads as "saved". */
export function savedJobIds(copies: ReadonlyArray<{ jobId: string }>): Set<string> {
	return new Set(copies.map((copy) => copy.jobId));
}

/** Saved copies whose job has no row among the loaded server jobs (removed on the server, or not loaded yet). */
export function copiesWithoutServerRows<Copy extends { jobId: string }>(
	copies: readonly Copy[],
	jobs: ReadonlyArray<{ id: string }>,
): Copy[] {
	const jobIds = new Set(jobs.map((job) => job.id));
	return copies.filter((copy) => !jobIds.has(copy.jobId));
}

export function downloadsView({
	online,
	queryFailed,
	failure,
	copyCount,
	copiesLoading,
	copiesFailed,
	jobCount,
}: DownloadsViewInput): DownloadsView {
	const unreachable = !online || (queryFailed && isUnreachable(failure));
	if (unreachable && copiesLoading) return "saved-loading";
	if (unreachable && copiesFailed) return "saved-error";
	if (unreachable) return copyCount > 0 ? "saved-copies" : "list";
	return queryFailed && jobCount === 0 ? "error" : "list";
}

/**
 * Loaded jobs survive a failed refetch, so the list shows stale data: say so, with a retry that
 * refetches instead of loading another page. Independent of further pagination — the failure is
 * visible even when every page is already loaded. While the next page loads, its own indicator stands.
 */
export function downloadsStaleErrorVisible({ queryFailed, jobCount, isFetchingNextPage }: DownloadsStaleErrorInput): boolean {
	return queryFailed && jobCount > 0 && !isFetchingNextPage;
}

/**
 * The saved-copies section and the copies-index error live outside the server query state: local
 * files exist regardless of it, so they show in the error and empty branches too. A failed copies
 * index also suppresses the empty state — with the index unread, "no downloads" would be a guess.
 */
export function downloadsCopySections({
	view,
	jobCount,
	orphanCopyCount,
	copiesFailed,
}: DownloadsCopySectionsInput): DownloadsCopySections {
	const inServerList = view === "error" || view === "list";
	return {
		showOrphanCopies: inServerList && orphanCopyCount > 0,
		showCopiesError: inServerList && copiesFailed,
		isEmpty: jobCount === 0 && orphanCopyCount === 0 && !copiesFailed,
	};
}
