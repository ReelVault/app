import { afterEach, describe, expect, test } from "bun:test";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { currentQueryClient, retryQueryWhileOnline } from "@/common/api/queries/query-client";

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
});
