import { describe, expect, test } from "bun:test";
import type { PaginatedResponse } from "@reelvault/sdk/common";
import { fetchCursorPages, MAX_CURSOR_PAGES } from "@/common/features/browse/cursor-pages";

function makePage<T>(data: T[], nextCursor?: string): PaginatedResponse<T> {
	return {
		page: 1,
		limit: data.length,
		total: data.length,
		totalPages: 1,
		data,
		hasMore: nextCursor !== undefined,
		...(nextCursor !== undefined ? { nextCursor } : {}),
	};
}

describe("fetchCursorPages", () => {
	test("returns every row across a normal cursor sequence", async () => {
		const pages = new Map<string | undefined, PaginatedResponse<number>>([
			[undefined, makePage([1, 2], "c1")],
			["c1", makePage([3], "c2")],
			["c2", makePage([4, 5])],
		]);
		const rows = await fetchCursorPages((cursor) => Promise.resolve(pages.get(cursor) ?? makePage([])));
		expect(rows).toEqual([1, 2, 3, 4, 5]);
	});

	test("returns a single page without a cursor", async () => {
		const rows = await fetchCursorPages(() => Promise.resolve(makePage(["only"])));
		expect(rows).toEqual(["only"]);
	});

	test("rejects when the server repeats a cursor", async () => {
		let calls = 0;
		const fetchPage = (_cursor: string | undefined): Promise<PaginatedResponse<number>> => {
			calls++;
			return Promise.resolve(makePage([calls], "stuck"));
		};
		await expect(fetchCursorPages(fetchPage)).rejects.toThrow('repeated cursor "stuck"');
		expect(calls).toBeLessThan(5);
	});

	test("rejects when cursors cycle back to an earlier one", async () => {
		const fetchPage = (cursor: string | undefined): Promise<PaginatedResponse<number>> => {
			if (cursor === undefined) return Promise.resolve(makePage([1], "a"));
			if (cursor === "a") return Promise.resolve(makePage([2], "b"));
			return Promise.resolve(makePage([3], "a"));
		};
		await expect(fetchCursorPages(fetchPage)).rejects.toThrow('repeated cursor "a"');
	});

	test("rejects after the page limit instead of paging forever", async () => {
		let calls = 0;
		const fetchPage = (): Promise<PaginatedResponse<number>> => {
			calls++;
			return Promise.resolve(makePage([calls], `cursor-${calls}`));
		};
		await expect(fetchCursorPages(fetchPage)).rejects.toThrow(`exceeded ${MAX_CURSOR_PAGES} pages`);
		expect(calls).toBe(MAX_CURSOR_PAGES);
	});
});
