import { describe, expect, mock, test } from "bun:test";
import type { DownloadJob, DownloadsListItem, DownloadsListResponse } from "@reelvault/sdk/common";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { DOWNLOAD_POLL_INTERVAL_MS, applyDownloadProgress, isJobInProgress, jobSummary, statusLabel } = await import(
	"../src/common/features/downloads/download-logic"
);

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
});

describe("jobSummary", () => {
	test("a completed job with a known size shows the size, like the TV summary", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }))).toBe("1080p · Gotowe · 1.4 MB");
	});

	test("a completed job without a known size shows no size", () => {
		expect(jobSummary(job())).toBe("1080p · Gotowe");
	});

	test("a job in progress shows the rounded progress before the size", () => {
		const processing = job({ status: "processing", progressPercent: 42.4, sizeBytes: 2_097_152 });

		expect(jobSummary(processing)).toBe("1080p · Przygotowywanie · 42% · 2.0 MB");
	});

	test("a finished job never shows progress", () => {
		expect(jobSummary(job({ status: "failed", progressPercent: 80 }))).toBe("1080p · Błąd");
	});

	test("a saved job shows that it is on the phone and no size, like the phone summary", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }), { saved: true })).toBe("1080p · Gotowe · na telefonie");
	});

	test("an unsaved job shows neither the saved note nor the size, like the phone summary", () => {
		expect(jobSummary(job({ sizeBytes: 1_500_000 }), { saved: false })).toBe("1080p · Gotowe");
	});

	test("the size can be shown alongside the saved note when asked for", () => {
		const sized = job({ sizeBytes: 1_500_000 });

		expect(jobSummary(sized, { saved: true, includeSize: true })).toBe("1080p · Gotowe · 1.4 MB · na telefonie");
	});

	test("a small size reads in bytes", () => {
		expect(jobSummary(job({ sizeBytes: 512 }))).toBe("1080p · Gotowe · 512 B");
	});
});
