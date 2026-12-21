import { describe, expect, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

import {
	copiesWithoutServerRows,
	downloadsCopySections,
	downloadsStaleErrorVisible,
	downloadsView,
	savedJobIds,
} from "../src/common/features/downloads/downloads-view";

const DOWNLOADS_URL = "http://192.168.1.10:3030/v1/downloads";

interface ViewInput {
	online: boolean;
	queryFailed: boolean;
	failure: unknown;
	copyCount: number;
	copiesLoading: boolean;
	copiesFailed: boolean;
	jobCount: number;
}

function view(overrides: Partial<ViewInput>) {
	return downloadsView({
		online: true,
		queryFailed: false,
		failure: null,
		copyCount: 0,
		copiesLoading: false,
		copiesFailed: false,
		jobCount: 0,
		...overrides,
	});
}

describe("downloads view", () => {
	test("a device with no connection shows the saved copies when there are any", () => {
		expect(view({ online: false, copyCount: 2 })).toBe("saved-copies");
	});

	test("an unreachable server shows the saved copies when there are any", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(view({ queryFailed: true, failure: unreachable, copyCount: 2 })).toBe("saved-copies");
	});

	test("an unreachable server with no saved copies shows the empty list, not the error state", () => {
		const timedOut = new TimeoutError(DOWNLOADS_URL, 8_000);

		expect(view({ queryFailed: true, failure: timedOut })).toBe("list");
	});

	test("a failed request on a device with no connection and no saved copies shows the empty list", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(view({ online: false, queryFailed: true, failure: unreachable })).toBe("list");
	});

	test("a server that answers with an error shows the error state, even when saved copies exist", () => {
		const serverError = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, DOWNLOADS_URL);

		expect(view({ queryFailed: true, failure: serverError, copyCount: 2 })).toBe("error");
	});

	test("a healthy request shows the list", () => {
		expect(view({})).toBe("list");
	});

	test("while the copies load on a device with no connection the view waits instead of guessing from the count", () => {
		expect(view({ online: false, copiesLoading: true })).toBe("saved-loading");
	});

	test("while the copies load against an unreachable server the view waits instead of guessing from the count", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(view({ queryFailed: true, failure: unreachable, copiesLoading: true })).toBe("saved-loading");
	});

	test("loading copies do not hold back the online list", () => {
		expect(view({ copiesLoading: true })).toBe("list");
	});

	test("loading copies do not mask a server error", () => {
		const serverError = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, DOWNLOADS_URL);

		expect(view({ queryFailed: true, failure: serverError, copyCount: 2, copiesLoading: true })).toBe("error");
	});

	test("a failed copies index offline shows the copies error state instead of an empty list", () => {
		expect(view({ online: false, copiesFailed: true })).toBe("saved-error");
	});

	test("a failed copies index against an unreachable server shows the copies error state", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(view({ queryFailed: true, failure: unreachable, copiesFailed: true })).toBe("saved-error");
	});

	test("a failed copies index online leaves the server list in charge", () => {
		expect(view({ copiesFailed: true, jobCount: 2 })).toBe("list");
	});

	test("a failed next page keeps the loaded jobs instead of replacing them with the error state", () => {
		const serverError = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, DOWNLOADS_URL);

		expect(view({ queryFailed: true, failure: serverError, jobCount: 20 })).toBe("list");
	});
});

describe("downloadsStaleErrorVisible", () => {
	test("a failed refetch with loaded jobs shows the stale error, even when every page is loaded", () => {
		expect(downloadsStaleErrorVisible({ queryFailed: true, jobCount: 20, isFetchingNextPage: false })).toBe(true);
	});

	test("a failed refetch with a single loaded job still shows the stale error", () => {
		expect(downloadsStaleErrorVisible({ queryFailed: true, jobCount: 1, isFetchingNextPage: false })).toBe(true);
	});

	test("no loaded jobs means the full error state stands instead", () => {
		expect(downloadsStaleErrorVisible({ queryFailed: true, jobCount: 0, isFetchingNextPage: false })).toBe(false);
	});

	test("while the next page loads, its own indicator stands", () => {
		expect(downloadsStaleErrorVisible({ queryFailed: true, jobCount: 20, isFetchingNextPage: true })).toBe(false);
	});

	test("a healthy query shows no stale error", () => {
		expect(downloadsStaleErrorVisible({ queryFailed: false, jobCount: 20, isFetchingNextPage: false })).toBe(false);
	});
});

describe("downloadsCopySections", () => {
	test("orphan copies show under a server error with no jobs, alongside the error state", () => {
		expect(downloadsCopySections({ view: "error", jobCount: 0, orphanCopyCount: 2, copiesFailed: false })).toEqual({
			showOrphanCopies: true,
			showCopiesError: false,
			isEmpty: false,
		});
	});

	test("orphan copies show in the ordinary list", () => {
		expect(downloadsCopySections({ view: "list", jobCount: 3, orphanCopyCount: 1, copiesFailed: false }).showOrphanCopies).toBe(true);
	});

	test("a failed copies index shows its error block in the list and suppresses the false empty state", () => {
		expect(downloadsCopySections({ view: "list", jobCount: 0, orphanCopyCount: 0, copiesFailed: true })).toEqual({
			showOrphanCopies: false,
			showCopiesError: true,
			isEmpty: false,
		});
	});

	test("a failed copies index shows its error block under a server error too", () => {
		expect(downloadsCopySections({ view: "error", jobCount: 0, orphanCopyCount: 0, copiesFailed: true }).showCopiesError).toBe(true);
	});

	test("no jobs, no orphan copies and a readable index is the empty state", () => {
		expect(downloadsCopySections({ view: "list", jobCount: 0, orphanCopyCount: 0, copiesFailed: false })).toEqual({
			showOrphanCopies: false,
			showCopiesError: false,
			isEmpty: true,
		});
	});

	test("loaded jobs are never the empty state", () => {
		expect(downloadsCopySections({ view: "list", jobCount: 1, orphanCopyCount: 0, copiesFailed: false }).isEmpty).toBe(false);
	});

	test("the saved-copies views render copies themselves, so the sections stay hidden there", () => {
		for (const view of ["saved-copies", "saved-error", "saved-loading"] as const) {
			expect(downloadsCopySections({ view, jobCount: 0, orphanCopyCount: 2, copiesFailed: true })).toMatchObject({
				showOrphanCopies: false,
				showCopiesError: false,
			});
		}
	});
});

describe("savedJobIds", () => {
	test("no copies means nothing is saved", () => {
		expect(savedJobIds([]).size).toBe(0);
	});

	test("every copy's job id is saved", () => {
		const saved = savedJobIds([{ jobId: "job-1" }, { jobId: "job-2" }]);

		expect(saved.has("job-1")).toBe(true);
		expect(saved.has("job-2")).toBe(true);
		expect(saved.has("job-3")).toBe(false);
	});

	test("a repeated copy does not duplicate the job id", () => {
		expect(savedJobIds([{ jobId: "job-1" }, { jobId: "job-1" }]).size).toBe(1);
	});
});

describe("copiesWithoutServerRows", () => {
	test("keeps only copies whose job has no loaded server row", () => {
		const copies = [{ jobId: "job-1" }, { jobId: "job-removed" }, { jobId: "job-unloaded" }];

		expect(copiesWithoutServerRows(copies, [{ id: "job-1" }]).map((copy) => copy.jobId)).toEqual(["job-removed", "job-unloaded"]);
	});

	test("no copies or every copy loaded means an empty orphan section", () => {
		expect(copiesWithoutServerRows([], [{ id: "job-1" }])).toEqual([]);
		expect(copiesWithoutServerRows([{ jobId: "job-1" }], [{ id: "job-1" }])).toEqual([]);
	});
});
