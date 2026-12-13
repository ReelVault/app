import type { DownloadJob, DownloadStatus, DownloadsListResponse } from "@reelvault/sdk/common";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { formatDecimalForLocale } from "@/common/lib/format";

export const DOWNLOAD_POLL_INTERVAL_MS = 30_000;

const BYTE_UNIT_LABELS = ["B", "KB", "MB", "GB", "TB"] as const;
const BYTES_PER_UNIT = 1024;

interface JobSummaryOptions {
	saved?: boolean;
	includeSize?: boolean;
}

export interface JobActionsOptions {
	saved?: boolean;
}

export interface JobActions {
	inProgress: boolean;
	saveToPhone: boolean;
	playOffline: boolean;
	removeLocal: boolean;
	play: boolean;
	retry: boolean;
	cancel: boolean;
	removeFromServer: boolean;
}

export function isJobInProgress(job: { status: string }): boolean {
	return job.status === "pending" || job.status === "processing";
}

export function applyDownloadProgress(
	cached: DownloadsListResponse | undefined,
	update: { jobId: string; percent: number; state: DownloadStatus },
): DownloadsListResponse | undefined {
	if (cached === undefined) return undefined;
	return {
		...cached,
		data: cached.data.map((job) => (job.id === update.jobId ? { ...job, progressPercent: update.percent, status: update.state } : job)),
	};
}

// Omitting `saved` is the TV surface: no offline copies, and completed jobs stream instead.
// Phone passes whether an offline copy exists, so unsaved completed jobs offer saving, not streaming.
export function jobActions(job: { status: string }, options: JobActionsOptions = {}): JobActions {
	const saved = options.saved;
	const completed = job.status === "completed";
	const inProgress = isJobInProgress(job);
	return {
		inProgress,
		saveToPhone: saved === false && completed,
		playOffline: saved === true,
		removeLocal: saved === true,
		play: saved === undefined && completed,
		retry: job.status === "failed",
		cancel: inProgress,
		removeFromServer: true,
	};
}

export function statusLabel(status: string): string {
	if (status === "pending") return t().downloadsStatusPending();
	if (status === "processing") return t().downloadsStatusProcessing();
	if (status === "completed") return t().downloadsStatusCompleted();
	if (status === "failed") return t().downloadsStatusFailed();
	if (status === "cancelled") return t().downloadsStatusCancelled();
	return status;
}

function formatBytes(bytes: number): string {
	let value = bytes;
	let unit = 0;
	while (value >= BYTES_PER_UNIT && unit < BYTE_UNIT_LABELS.length - 1) {
		value /= BYTES_PER_UNIT;
		unit += 1;
	}
	const scaled = unit === 0 ? String(Math.round(value)) : formatDecimalForLocale(value, currentMessageLocale());
	return `${scaled} ${BYTE_UNIT_LABELS[unit]}`;
}

export function jobSummary(job: DownloadJob, options: JobSummaryOptions = {}): string {
	const parts = [job.quality, statusLabel(job.status)];
	if (isJobInProgress(job)) parts.push(`${Math.round(job.progressPercent)}%`);
	// Phone summaries omitted the size; TV summaries included it when known.
	const savedOmitted = options.saved === undefined;
	const includeSize = options.includeSize ?? savedOmitted;
	if (includeSize && job.sizeBytes != null) parts.push(formatBytes(job.sizeBytes));
	if (options.saved) parts.push(t().downloadsSaved());
	return parts.join(" · ");
}
