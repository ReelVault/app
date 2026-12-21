import { describe, expect, mock, test } from "bun:test";

import { DOWNLOAD_STATUSES, type DownloadJob, type DownloadsListItem, type DownloadsListResponse } from "@reelvault/sdk/common";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const {
	DOWNLOAD_POLL_INTERVAL_MS,
	applyDownloadProgress,
	applyDownloadProgressToPages,
	isJobInProgress,
	jobActions,
	jobSummary,
	statusLabel,
} = await import("../src/common/features/downloads/download-logic");

function job(overrides: Partial<DownloadJob> = {}): DownloadJob {
	return {
		id: "job-1",
		mediaFileId: "file-1",
		metadataId: null,
		quality: "1080p",
		status: "completed",
		progressPercent: 100,
		sizeBytes: null,
		fileName: "movie.mkv",
		downloadUrl: null,
		errorCode: null,
		createdAt: "2026-12-01T00:00:00.000Z",
		updatedAt: "2026-12-01T00:00:00.000Z",
		...overrides,
	};
}

function listItem(overrides: Partial<DownloadJob> = {}): DownloadsListItem {
	return {
		...job(overrides),
		pinned: false,
		type: "movie",
		mediaType: null,
		title: "A movie",
		seasonNumber: null,
		episodeNumber: null,
		episodeTitle: null,
	};
}

function listResponse(data: DownloadsListItem[]): DownloadsListResponse {
	return {
		page: 2,
		limit: 50,
		total: data.length,
		totalPages: 3,
		hasMore: true,
		data,
		quota: { usedBytes: 10, maxBytes: 0 },
	};
}

describe("download poll interval", () => {
	test("falls back to a thirty-second poll while a job is in progress", () => {
		expect(DOWNLOAD_POLL_INTERVAL_MS).toBe(30_000);
	});
});

describe("applyDownloadProgress", () => {
	test("patches percent and status of the matching job only", () => {
		const cached = listResponse([
			listItem({ id: "job-1", status: "processing", progressPercent: 10 }),
			listItem({ id: "job-2", status: "pending", progressPercent: 0 }),
		]);

		const result = applyDownloadProgress(cached, { jobId: "job-1", percent: 42, state: "processing" });

		expect(result?.data[0]?.progressPercent).toBe(42);
		expect(result?.data[0]?.status).toBe("processing");
		expect(result?.data[0]?.title).toBe("A movie");
		expect(result?.data[1]).toBe(cached.data[1]);
	});

	test("preserves quota and pagination fields", () => {
		const cached = listResponse([listItem({ id: "job-1", status: "processing", progressPercent: 10 })]);

		const result = applyDownloadProgress(cached, { jobId: "job-1", percent: 100, state: "completed" });

		expect(result?.quota).toBe(cached.quota);
		expect(result).toMatchObject({ page: 2, limit: 50, total: 1, totalPages: 3, hasMore: true });
		expect(result?.data[0]?.status).toBe("completed");
	});

	test("leaves jobs unchanged when no job matches", () => {
		const cached = listResponse([listItem({ id: "job-1", status: "processing", progressPercent: 10 })]);

		const result = applyDownloadProgress(cached, { jobId: "job-unknown", percent: 90, state: "processing" });

		expect(result?.data[0]).toBe(cached.data[0]);
		expect(result).toEqual(cached);
	});

	test("returns undefined when there is no cached list", () => {
		expect(applyDownloadProgress(undefined, { jobId: "job-1", percent: 42, state: "processing" })).toBeUndefined();
	});
});

describe("applyDownloadProgressToPages", () => {
	test("patches only the page holding the job and keeps the other pages identical", () => {
		const first = listResponse([listItem({ id: "job-1", status: "processing", progressPercent: 10 })]);
		const second = listResponse([listItem({ id: "job-2", status: "processing", progressPercent: 20 })]);
		const cached = { pages: [first, second], pageParams: [1, 2] };

		const result = applyDownloadProgressToPages(cached, { jobId: "job-2", percent: 77, state: "processing" });

		expect(result?.pages[0]).toBe(first);
		expect(result?.pages[1]?.data[0]?.progressPercent).toBe(77);
		expect(result?.pages[1]?.data[0]?.status).toBe("processing");
		expect(result?.pageParams).toEqual([1, 2]);
	});

	test("leaves every page identical when no loaded job matches", () => {
		const first = listResponse([listItem({ id: "job-1" })]);
		const cached = { pages: [first], pageParams: [1] };

		const result = applyDownloadProgressToPages(cached, { jobId: "job-unknown", percent: 1, state: "pending" });

		expect(result?.pages[0]).toBe(first);
	});

	test("returns undefined when there is no cached pages data", () => {
		expect(applyDownloadProgressToPages(undefined, { jobId: "job-1", percent: 42, state: "processing" })).toBeUndefined();
	});
});

describe("isJobInProgress", () => {
	test("pending and processing jobs are in progress", () => {
		expect(isJobInProgress({ status: "pending" })).toBe(true);
		expect(isJobInProgress({ status: "processing" })).toBe(true);
	});

	test("completed, failed and cancelled jobs are not in progress", () => {
		expect(isJobInProgress({ status: "completed" })).toBe(false);
		expect(isJobInProgress({ status: "failed" })).toBe(false);
		expect(isJobInProgress({ status: "cancelled" })).toBe(false);
	});

	test("an unknown status is not in progress", () => {
		expect(isJobInProgress({ status: "queued" })).toBe(false);
	});
});

describe("statusLabel", () => {
	test("known statuses read in the current language", () => {
		expect(statusLabel("pending")).toBe("Oczekuje");
		expect(statusLabel("processing")).toBe("Przygotowywanie");
		expect(statusLabel("completed")).toBe("Gotowe");
		expect(statusLabel("failed")).toBe("Błąd");
		expect(statusLabel("cancelled")).toBe("Anulowano");
	});

	test("an unknown status reads as itself", () => {
		expect(statusLabel("queued")).toBe("queued");
	});

	test("every status the SDK defines has a translated label", () => {
		for (const status of DOWNLOAD_STATUSES) {
			expect(statusLabel(status)).not.toBe(status);
		}
	});
});

describe("jobActions", () => {
	// The server's per-job decisions (admin-actions.service downloadActions):
	// refresh retries a failed/cancelled job, cancel stops an active one, delete always allowed with permission.
	const ACTIVE = {
		refresh: { allowed: false, code: "download.not_retryable" },
		cancel: { allowed: true },
		delete: { allowed: true },
	} as const;
	const RETRYABLE = {
		refresh: { allowed: true },
		cancel: { allowed: false, code: "download.cancel_unavailable" },
		delete: { allowed: true },
	} as const;
	const FINISHED = {
		refresh: { allowed: false, code: "download.not_retryable" },
		cancel: { allowed: false, code: "download.cancel_unavailable" },
		delete: { allowed: true },
	} as const;

	test("phone still loading copies offers neither saving nor offline playback nor streaming", () => {
		expect(jobActions({ status: "completed", actions: FINISHED }, { surface: "phone", saved: undefined })).toMatchObject({
			saveToPhone: false,
			playOffline: false,
			removeLocal: false,
			play: false,
		});
	});

	test("phone without a copy offers saving a completed job, not streaming it", () => {
		expect(jobActions({ status: "completed", actions: FINISHED }, { surface: "phone", saved: false })).toMatchObject({
			saveToPhone: true,
			playOffline: false,
			removeLocal: false,
			play: false,
			removeFromServer: true,
		});
	});

	test("phone without a copy offers no saving for a job still in progress, but the server cancel", () => {
		expect(jobActions({ status: "pending", actions: ACTIVE }, { surface: "phone", saved: false })).toMatchObject({
			inProgress: true,
			saveToPhone: false,
			playOffline: false,
			removeLocal: false,
			play: false,
			cancel: true,
			retry: false,
		});
	});

	test("phone with a copy offers offline playback and removal, not saving or streaming", () => {
		expect(jobActions({ status: "completed", actions: FINISHED }, { surface: "phone", saved: true })).toMatchObject({
			saveToPhone: false,
			playOffline: true,
			removeLocal: true,
			play: false,
		});
	});

	test("phone with a copy of a failed job still offers the server retry and removal", () => {
		expect(jobActions({ status: "failed", actions: RETRYABLE }, { surface: "phone", saved: true })).toMatchObject({
			saveToPhone: false,
			play: false,
			retry: true,
			removeFromServer: true,
		});
	});

	test("a cancelled job is retryable when the server allows the refresh", () => {
		expect(jobActions({ status: "cancelled", actions: RETRYABLE }, { surface: "phone", saved: false })).toMatchObject({
			retry: true,
			cancel: false,
		});
	});

	test("status alone never offers a server action the server refused", () => {
		expect(jobActions({ status: "failed", actions: FINISHED }, { surface: "tv" })).toMatchObject({
			retry: false,
			removeFromServer: true,
		});
		expect(jobActions({ status: "processing", actions: FINISHED }, { surface: "tv" })).toMatchObject({ cancel: false });
	});

	test("a job without server decisions offers no server actions, whatever its status", () => {
		expect(jobActions({ status: "failed" }, { surface: "phone", saved: false })).toMatchObject({
			retry: false,
			cancel: false,
			removeFromServer: false,
		});
	});

	test("a permission refusal hides server removal even for a completed job", () => {
		const refused = {
			cancel: { allowed: false, code: "permission.denied" },
			delete: { allowed: false, code: "permission.denied" },
		} as const;
		expect(jobActions({ status: "completed", actions: refused }, { surface: "tv" })).toMatchObject({
			play: true,
			removeFromServer: false,
			cancel: false,
		});
	});

	test("tv offers streaming a completed job and no offline actions", () => {
		expect(jobActions({ status: "completed", actions: FINISHED }, { surface: "tv" })).toMatchObject({
			saveToPhone: false,
			playOffline: false,
			removeLocal: false,
			play: true,
		});
	});

	test("tv offers no streaming for a job still in progress", () => {
		expect(jobActions({ status: "processing", actions: ACTIVE }, { surface: "tv" })).toMatchObject({
			inProgress: true,
			play: false,
			cancel: true,
		});
	});

	test("tv offers retry for a failed job and never the phone actions even when saved is passed", () => {
		expect(jobActions({ status: "failed", actions: RETRYABLE }, { surface: "tv", saved: true })).toMatchObject({
			saveToPhone: false,
			playOffline: false,
			removeLocal: false,
			play: false,
			retry: true,
		});
	});
});

describe("jobSummary", () => {
	test("a completed job with a known size shows the size, like the TV summary", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }), { surface: "tv" })).toBe("1080p · Gotowe · 1,4 MB");
	});

	test("a completed job without a known size shows no size", () => {
		expect(jobSummary(job(), { surface: "tv" })).toBe("1080p · Gotowe");
	});

	test("a job in progress shows the rounded progress before the size", () => {
		const processing = job({ status: "processing", progressPercent: 42.4, sizeBytes: 2_097_152 });

		expect(jobSummary(processing, { surface: "tv" })).toBe("1080p · Przygotowywanie · 42% · 2,0 MB");
	});

	test("a finished job never shows progress", () => {
		expect(jobSummary(job({ status: "failed", progressPercent: 80 }), { surface: "tv" })).toBe("1080p · Błąd");
	});

	test("a saved job shows that it is on the phone and no size, like the phone summary", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }), { surface: "phone", saved: true })).toBe("1080p · Gotowe · na telefonie");
	});

	test("an unsaved job shows neither the saved note nor the size, like the phone summary", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }), { surface: "phone", saved: false })).toBe("1080p · Gotowe");
	});

	test("a phone job still loading copies shows neither the saved note nor the size", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }), { surface: "phone", saved: undefined })).toBe("1080p · Gotowe");
	});

	test("the size can be shown alongside the saved note when asked for", () => {
		const sized = job({ sizeBytes: 1_500_000 });

		expect(jobSummary(sized, { surface: "phone", saved: true, includeSize: true })).toBe("1080p · Gotowe · 1,4 MB · na telefonie");
	});

	test("a small size reads in bytes", () => {
		expect(jobSummary(job({ sizeBytes: 512 }), { surface: "tv" })).toBe("1080p · Gotowe · 512 B");
	});
});
