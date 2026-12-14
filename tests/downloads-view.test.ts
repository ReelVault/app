import { describe, expect, test } from "bun:test";
import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { copiesWithoutServerRows, downloadsView, savedJobIds } from "../src/common/features/downloads/downloads-view";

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
