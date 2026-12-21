import type { DownloadJob, DownloadsListResponse, DownloadStatus, ResourceActions } from "@reelvault/sdk/common";
import type { InfiniteData } from "@tanstack/react-query";

import { resolveAction } from "@/common/features/viewer/viewer-logic";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { formatDecimalForLocale } from "@/common/lib/format";

export const DOWNLOAD_POLL_INTERVAL_MS = 30_000;

const BYTE_UNIT_LABELS = ["B", "KB", "MB", "GB", "TB"] as const;
const BYTES_PER_UNIT = 1024;

type DownloadSurface = "phone" | "tv";

interface JobSummaryOptions {
	surface: DownloadSurface;
	saved?: boolean;
	includeSize?: boolean;
}

export interface JobActionsOptions {
	surface: DownloadSurface;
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

/** Patches the one loaded page holding the job; other pages keep their identity. */
export function applyDownloadProgressToPages(
	cached: InfiniteData<DownloadsListResponse, number> | undefined,
	update: { jobId: string; percent: number; state: DownloadStatus },
): InfiniteData<DownloadsListResponse, number> | undefined {
	if (cached === undefined) return undefined;
	return {
		...cached,
		pages: cached.pages.map((page) => {
			if (!page.data.some((job) => job.id === update.jobId)) return page;
			return applyDownloadProgress(page, update) ?? page;
		}),
	};
}

/**
 * Server-owned job actions (`refresh` retries, `cancel`, `delete`) come from the job's
 * server decisions, never from its status. The phone-local actions and TV streaming
 * have no server decision, so they stay local: a saved copy decides the former, a
 * completed job the latter.
 */
export function jobActions(job: { status: string; actions?: ResourceActions | undefined }, options: JobActionsOptions): JobActions {
	const { surface, saved } = options;
	const onPhone = surface === "phone";
	const completed = job.status === "completed";
	return {
		inProgress: isJobInProgress(job),
		saveToPhone: onPhone && saved === false && completed,
		playOffline: onPhone && saved === true,
		removeLocal: onPhone && saved === true,
		play: !onPhone && completed,
		retry: resolveAction(job.actions, "refresh").allowed,
		cancel: resolveAction(job.actions, "cancel").allowed,
		removeFromServer: resolveAction(job.actions, "delete").allowed,
	};
}

const DOWNLOAD_STATUS_LABELS: Record<DownloadStatus, () => string> = {
	pending: () => t().downloadsStatusPending(),
	processing: () => t().downloadsStatusProcessing(),
	completed: () => t().downloadsStatusCompleted(),
	failed: () => t().downloadsStatusFailed(),
	cancelled: () => t().downloadsStatusCancelled(),
};

function isDownloadStatus(status: string): status is DownloadStatus {
	return Object.hasOwn(DOWNLOAD_STATUS_LABELS, status);
}

export function statusLabel(status: string): string {
	return isDownloadStatus(status) ? DOWNLOAD_STATUS_LABELS[status]() : status;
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

export function jobSummary(job: DownloadJob, options: JobSummaryOptions): string {
	const parts = [job.quality, statusLabel(job.status)];
	if (isJobInProgress(job)) parts.push(`${Math.round(job.progressPercent)}%`);
	// Phone summaries omit the size; TV summaries include it when known.
	const includeSize = options.includeSize ?? options.surface === "tv";
	if (includeSize && job.sizeBytes != null) parts.push(formatBytes(job.sizeBytes));
	if (options.saved === true) parts.push(t().downloadsSaved());
	return parts.join(" · ");
}
