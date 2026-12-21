import { describe, expect, test } from "bun:test";

import { runWithFailureReport } from "@/common/lib/async";

describe("runWithFailureReport", () => {
	test("a resolved action runs without reporting a failure", async () => {
		let failures = 0;
		await runWithFailureReport(
			() => Promise.resolve(),
			() => {
				failures += 1;
			},
		);
		expect(failures).toBe(0);
	});

	test("a rejected action (for example a failed persist) is reported instead of escaping", async () => {
		let failures = 0;
		await expect(
			runWithFailureReport(
				() => Promise.reject(new Error("SecureStore locked")),
				() => {
					failures += 1;
				},
			),
		).resolves.toBeUndefined();
		expect(failures).toBe(1);
	});
});
