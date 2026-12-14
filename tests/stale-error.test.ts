import { describe, expect, test } from "bun:test";
import { headerFailureVisible, staleErrorVisible } from "@/common/lib/stale-error";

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

describe("headerFailureVisible", () => {
	test("a failed header with loaded header data shows next to the grid", () => {
		expect(headerFailureVisible({ queryFailed: true, hasHeaderData: true, itemCount: 0 })).toBe(true);
	});

	test("a failed header with loaded items but no header data still shows next to the grid", () => {
		expect(headerFailureVisible({ queryFailed: true, hasHeaderData: false, itemCount: 3 })).toBe(true);
	});

	test("a failed header with neither header data nor items leaves the full-screen error standing", () => {
		expect(headerFailureVisible({ queryFailed: true, hasHeaderData: false, itemCount: 0 })).toBe(false);
	});

	test("a healthy header shows no failure", () => {
		expect(headerFailureVisible({ queryFailed: false, hasHeaderData: false, itemCount: 3 })).toBe(false);
	});
});
