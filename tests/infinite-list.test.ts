import { describe, expect, test } from "bun:test";

import { findRowInListQueries, flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";

function makeLoader(hasNextPage: boolean | undefined, isFetchingNextPage: boolean) {
	let calls = 0;
	const query = {
		hasNextPage,
		isFetchingNextPage,
		fetchNextPage: (): Promise<unknown> => {
			calls += 1;
			return Promise.resolve();
		},
	};
	return { query, calls: () => calls };
}

describe("flattenPages", () => {
	test("returns an empty array for undefined pages", () => {
		expect(flattenPages(undefined)).toEqual([]);
	});

	test("returns an empty array for no pages", () => {
		expect(flattenPages([])).toEqual([]);
	});

	test("preserves page and row order across multiple pages, including empty pages", () => {
		const pages = [{ data: ["a", "b"] }, { data: [] }, { data: ["c"] }, { data: [] }, { data: ["d", "e"] }];
		expect(flattenPages(pages)).toEqual(["a", "b", "c", "d", "e"]);
	});

	test("returns an empty array when every page is empty", () => {
		expect(flattenPages([{ data: [] }, { data: [] }])).toEqual([]);
	});

	test("does not mutate the input pages", () => {
		const pages = [{ data: [1, 2] }, { data: [] }, { data: [3] }];
		const snapshot = pages.map((page) => ({ data: [...page.data] }));
		const rows = flattenPages(pages);
		expect(pages).toEqual(snapshot);
		rows.push(99);
		expect(pages).toEqual(snapshot);
	});
});

describe("findRowInListQueries", () => {
	const isListKey = (queryKey: readonly unknown[]): boolean =>
		queryKey[0] === "collections" && (queryKey.length === 1 || queryKey[1] === "by-name");
	const row = (id: string) => ({ id, title: `Title ${id}` });

	test("finds the row in a later page of an accepted list query", () => {
		const entries = [
			[["collections"], { pages: [{ data: [row("a")] }, { data: [row("b"), row("c")] }] }] as const,
			[["collections", "c-1"], { pages: [{ data: [row("c")] }] }] as const,
		];

		expect(findRowInListQueries(entries, "c", isListKey)).toEqual(row("c"));
	});

	test("skips queries the predicate rejects and queries without data", () => {
		const entries = [
			[["collections", "c-1"], { pages: [{ data: [row("c")] }] }] as const,
			[["collections", "by-name", "x"], undefined] as const,
		];

		expect(findRowInListQueries(entries, "c", isListKey)).toBeUndefined();
	});

	test("returns undefined for a cold cache and for an unknown id", () => {
		expect(findRowInListQueries([], "c", isListKey)).toBeUndefined();
		expect(findRowInListQueries([[["collections"], { pages: [{ data: [row("a")] }] }] as const], "c", isListKey)).toBeUndefined();
	});
});

describe("loadNextPage", () => {
	test("does nothing when hasNextPage is false", () => {
		const { query, calls } = makeLoader(false, false);
		loadNextPage(query);
		expect(calls()).toBe(0);
	});

	test("does nothing when hasNextPage is undefined", () => {
		const { query, calls } = makeLoader(undefined, false);
		loadNextPage(query);
		expect(calls()).toBe(0);
	});

	test("does nothing while a page is already being fetched", () => {
		const { query, calls } = makeLoader(true, true);
		loadNextPage(query);
		expect(calls()).toBe(0);
	});

	test("calls fetchNextPage exactly once when there is a next page and nothing is fetching", () => {
		const { query, calls } = makeLoader(true, false);
		loadNextPage(query);
		expect(calls()).toBe(1);
	});
});

function makeRetryLoader(hasNextPage: boolean | undefined, isFetchingNextPage: boolean) {
	let refetches = 0;
	let nextPages = 0;
	const query = {
		hasNextPage,
		isFetchingNextPage,
		fetchNextPage: (): Promise<unknown> => {
			nextPages += 1;
			return Promise.resolve();
		},
		refetch: (): Promise<unknown> => {
			refetches += 1;
			return Promise.resolve();
		},
	};
	return { query, refetches: () => refetches, nextPages: () => nextPages };
}

describe("retryLoadedPages", () => {
	test("refetches the loaded pages when every page is already loaded, instead of doing nothing", () => {
		const { query, refetches, nextPages } = makeRetryLoader(false, false);
		retryLoadedPages(query);
		expect(refetches()).toBe(1);
		expect(nextPages()).toBe(0);
	});

	test("refetches instead of appending another page when a next page exists", () => {
		const { query, refetches, nextPages } = makeRetryLoader(true, false);
		retryLoadedPages(query);
		expect(refetches()).toBe(1);
		expect(nextPages()).toBe(0);
	});

	test("refetches when hasNextPage is undefined", () => {
		const { query, refetches, nextPages } = makeRetryLoader(undefined, false);
		retryLoadedPages(query);
		expect(refetches()).toBe(1);
		expect(nextPages()).toBe(0);
	});
});
