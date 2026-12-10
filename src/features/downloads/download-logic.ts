import type { DownloadJob } from "@reelvault/sdk/common";
import { t } from "@/i18n/messages";

export const DOWNLOAD_POLL_INTERVAL_MS = 5000;

const BYTE_UNIT_LABELS = ["B", "KB", "MB", "GB", "TB"] as const;
const BYTES_PER_UNIT = 1024;

interface JobSummaryOptions {
	saved?: boolean;
	includeSize?: boolean;
}

export function isJobInProgress(job: { status: string }): boolean {
	return job.status === "pending" || job.status === "processing";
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
	return `${value.toFixed(unit === 0 ? 0 : 1)} ${BYTE_UNIT_LABELS[unit]}`;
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
