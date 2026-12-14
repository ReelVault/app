import { describe, expect, test } from "bun:test";
import { staleErrorVisible } from "@/common/lib/stale-error";

describe("staleErrorVisible", () => {
	test("a failed refetch with loaded data shows the stale error", () => {
		expect(staleErrorVisible({ queryFailed: true, hasData: true })).toBe(true);
	});

	test("a failed refetch without data leaves the full error state standing", () => {
		expect(staleErrorVisible({ queryFailed: true, hasData: false })).toBe(false);
	});

	test("a healthy query with data shows no stale error", () => {
		expect(staleErrorVisible({ queryFailed: false, hasData: true })).toBe(false);
	});

	test("a healthy query without data is neither an error nor stale", () => {
		expect(staleErrorVisible({ queryFailed: false, hasData: false })).toBe(false);
	});
});
