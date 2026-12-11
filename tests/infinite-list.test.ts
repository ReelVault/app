import { describe, expect, test } from "bun:test";
import { flattenPages, loadNextPage } from "@/common/features/browse/infinite-list";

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
