import { describe, expect, test } from "bun:test";
import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { downloadsView, savedJobIds } from "../src/common/features/downloads/downloads-view";

const DOWNLOADS_URL = "http://192.168.1.10:3030/v1/downloads";

describe("downloads view", () => {
	test("a device with no connection shows the saved copies when there are any", () => {
		expect(downloadsView({ online: false, queryFailed: false, failure: null, copyCount: 2, copiesLoading: false })).toBe("saved-copies");
	});

	test("an unreachable server shows the saved copies when there are any", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(downloadsView({ online: true, queryFailed: true, failure: unreachable, copyCount: 2, copiesLoading: false })).toBe(
			"saved-copies",
		);
	});

	test("an unreachable server with no saved copies shows the empty list, not the error state", () => {
		const timedOut = new TimeoutError(DOWNLOADS_URL, 8_000);

		expect(downloadsView({ online: true, queryFailed: true, failure: timedOut, copyCount: 0, copiesLoading: false })).toBe("list");
	});

	test("a failed request on a device with no connection and no saved copies shows the empty list", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(downloadsView({ online: false, queryFailed: true, failure: unreachable, copyCount: 0, copiesLoading: false })).toBe("list");
	});

	test("a server that answers with an error shows the error state, even when saved copies exist", () => {
		const serverError = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, DOWNLOADS_URL);

		expect(downloadsView({ online: true, queryFailed: true, failure: serverError, copyCount: 2, copiesLoading: false })).toBe("error");
	});

	test("a healthy request shows the list", () => {
		expect(downloadsView({ online: true, queryFailed: false, failure: null, copyCount: 0, copiesLoading: false })).toBe("list");
	});

	test("while the copies load on a device with no connection the view waits instead of guessing from the count", () => {
		expect(downloadsView({ online: false, queryFailed: false, failure: null, copyCount: 0, copiesLoading: true })).toBe("saved-loading");
	});

	test("while the copies load against an unreachable server the view waits instead of guessing from the count", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(downloadsView({ online: true, queryFailed: true, failure: unreachable, copyCount: 0, copiesLoading: true })).toBe(
			"saved-loading",
		);
	});

	test("loading copies do not hold back the online list", () => {
		expect(downloadsView({ online: true, queryFailed: false, failure: null, copyCount: 0, copiesLoading: true })).toBe("list");
	});

	test("loading copies do not mask a server error", () => {
		const serverError = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, DOWNLOADS_URL);

		expect(downloadsView({ online: true, queryFailed: true, failure: serverError, copyCount: 2, copiesLoading: true })).toBe("error");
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
