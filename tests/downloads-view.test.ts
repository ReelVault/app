import { describe, expect, test } from "bun:test";
import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { downloadsView } from "../src/common/features/downloads/downloads-view";

const DOWNLOADS_URL = "http://192.168.1.10:3030/v1/downloads";

describe("downloads view", () => {
	test("a device with no connection shows the saved copies when there are any", () => {
		expect(downloadsView({ online: false, queryFailed: false, failure: null, copyCount: 2 })).toBe("saved-copies");
	});

	test("an unreachable server shows the saved copies when there are any", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(downloadsView({ online: true, queryFailed: true, failure: unreachable, copyCount: 2 })).toBe("saved-copies");
	});

	test("an unreachable server with no saved copies shows the empty list, not the error state", () => {
		const timedOut = new TimeoutError(DOWNLOADS_URL, 8_000);

		expect(downloadsView({ online: true, queryFailed: true, failure: timedOut, copyCount: 0 })).toBe("list");
	});

	test("a failed request on a device with no connection and no saved copies shows the empty list", () => {
		const unreachable = new NetworkError("Network request failed", DOWNLOADS_URL);

		expect(downloadsView({ online: false, queryFailed: true, failure: unreachable, copyCount: 0 })).toBe("list");
	});

	test("a server that answers with an error shows the error state, even when saved copies exist", () => {
		const serverError = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, DOWNLOADS_URL);

		expect(downloadsView({ online: true, queryFailed: true, failure: serverError, copyCount: 2 })).toBe("error");
	});

	test("a healthy request shows the list", () => {
		expect(downloadsView({ online: true, queryFailed: false, failure: null, copyCount: 0 })).toBe("list");
	});
});
