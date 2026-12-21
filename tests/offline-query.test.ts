import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { onlineManager, QueryClient } from "@tanstack/react-query";

import { currentQueryClient, retryQueryWhileOnline } from "@/common/api/queries/query-client";

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

afterEach(() => {
	onlineManager.setOnline(true);
});

describe("offline query behavior", () => {
	test("the app query client attempts offline queries and skips retries while offline", () => {
		const defaults = currentQueryClient().getDefaultOptions();
		expect(defaults.queries?.networkMode).toBe("offlineFirst");
		expect(defaults.mutations?.networkMode).toBe("offlineFirst");
		expect(defaults.queries?.retry).toBe(retryQueryWhileOnline);
	});

	test("retries are allowed once online and stopped while offline", () => {
		onlineManager.setOnline(true);
		expect(retryQueryWhileOnline(0)).toBe(true);
		expect(retryQueryWhileOnline(1)).toBe(false);
		onlineManager.setOnline(false);
		expect(retryQueryWhileOnline(0)).toBe(false);
	});

	test("settled HTTP verdicts are not retried while transient failures still retry once", () => {
		onlineManager.setOnline(true);
		for (const status of [400, 401, 403, 404, 409, 422]) {
			expect(retryQueryWhileOnline(0, new ReelVaultError(status, "Settled", null, "http://server"))).toBe(false);
		}
		for (const status of [408, 425, 429, 500, 503]) {
			expect(retryQueryWhileOnline(0, new ReelVaultError(status, "Transient", null, "http://server"))).toBe(true);
		}
		expect(retryQueryWhileOnline(0, new NetworkError("x", "http://server"))).toBe(true);
		expect(retryQueryWhileOnline(0, new TimeoutError("http://server", 1_000))).toBe(true);
		expect(retryQueryWhileOnline(0, new Error("transport wrapper"))).toBe(true);
		expect(retryQueryWhileOnline(1, new ReelVaultError(503, "Down", null, "http://server"))).toBe(false);
		onlineManager.setOnline(false);
		expect(retryQueryWhileOnline(0, new ReelVaultError(503, "Down", null, "http://server"))).toBe(false);
	});

	test("a settled query failure runs once while a transient one retries once", async () => {
		const client = new QueryClient({ defaultOptions: currentQueryClient().getDefaultOptions() });
		let settledAttempts = 0;
		let transientAttempts = 0;
		const rejected = (attempt: () => void, error: Error) =>
			client.query({
				queryKey: ["retry-policy", error.message],
				queryFn: () => {
					attempt();
					return Promise.reject(error);
				},
				retryDelay: 0,
			});

		await expect(
			rejected(
				() => {
					settledAttempts += 1;
				},
				new ReelVaultError(404, "Not Found", null, "http://server"),
			),
		).rejects.toThrow();
		await expect(
			rejected(
				() => {
					transientAttempts += 1;
				},
				new ReelVaultError(503, "Unavailable", null, "http://server"),
			),
		).rejects.toThrow();
		client.clear();
		expect(settledAttempts).toBe(1);
		expect(transientAttempts).toBe(2);
	});

	test("an offline query settles as an error instead of pausing forever", async () => {
		const client = new QueryClient({ defaultOptions: currentQueryClient().getDefaultOptions() });
		onlineManager.setOnline(false);
		const settled = await Promise.race([
			client
				.query({
					queryKey: ["offline-settles"],
					queryFn: () => Promise.reject(new Error("network down")),
					retryDelay: 0,
				})
				.then(
					() => "resolved",
					() => "rejected",
				),
			new Promise<string>((resolve) => {
				setTimeout(() => resolve("paused"), 200);
			}),
		]);
		client.clear();
		expect(settled).toBe("rejected");
	});

	test("per-query retry overrides use the shared online and transient retry policy", () => {
		const viewer = compactSource("src/common/features/viewer/use-viewer.ts");
		expect(viewer).toContain("retry:retryQueryWhileOnline");
		expect(viewer).not.toContain("viewerRetry");
		expect(compactSource("src/common/features/app-update/use-app-update.ts")).toContain("retry:retryQueryWhileOnline");
	});
});
