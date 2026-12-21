import { describe, expect, test } from "bun:test";

import { collectionScreenState, headerFailureVisible, staleErrorVisible } from "@/common/lib/stale-error";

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

describe("collectionScreenState", () => {
	test("both halves failing with no rows is the full-screen failure, with no stale note stacked on it", () => {
		expect(collectionScreenState({ headerFailed: true, hasHeaderData: false, itemsFailed: true, itemCount: 0 })).toEqual({
			failed: true,
			collectionStale: false,
		});
	});

	test("an items failure with no rows is the full-screen failure even when the header is fine", () => {
		expect(collectionScreenState({ headerFailed: false, hasHeaderData: true, itemsFailed: true, itemCount: 0 })).toEqual({
			failed: true,
			collectionStale: false,
		});
	});

	test("a header failure next to loaded items is a stale note, not the full-screen failure", () => {
		expect(collectionScreenState({ headerFailed: true, hasHeaderData: false, itemsFailed: false, itemCount: 3 })).toEqual({
			failed: false,
			collectionStale: true,
		});
	});

	test("a header failure with loaded header data but no items yet is a stale note", () => {
		expect(collectionScreenState({ headerFailed: true, hasHeaderData: true, itemsFailed: false, itemCount: 0 })).toEqual({
			failed: false,
			collectionStale: true,
		});
	});

	test("healthy halves have neither failure", () => {
		expect(collectionScreenState({ headerFailed: false, hasHeaderData: true, itemsFailed: false, itemCount: 3 })).toEqual({
			failed: false,
			collectionStale: false,
		});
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
