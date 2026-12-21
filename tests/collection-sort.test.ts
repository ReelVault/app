import { describe, expect, test } from "bun:test";

import type { CollectionSortMode } from "@reelvault/sdk/common";

import { collectionSort } from "@/common/lib/collection-sort";

describe("collectionSort", () => {
	test("manual sorts by collection order ascending", () => {
		expect(collectionSort("manual")).toEqual({ sortBy: "collectionOrder", sortOrder: "asc" });
	});

	test("release_date sorts by release date ascending", () => {
		expect(collectionSort("release_date")).toEqual({ sortBy: "releaseDate", sortOrder: "asc" });
	});

	test("alphabetical sorts by sort title ascending", () => {
		expect(collectionSort("alphabetical")).toEqual({ sortBy: "sortTitle", sortOrder: "asc" });
	});

	test("recently_added sorts by recentlyAdded descending", () => {
		expect(collectionSort("recently_added")).toEqual({ sortBy: "recentlyAdded", sortOrder: "desc" });
	});

	test("unknown and missing modes fall back to creation date descending", () => {
		// An older server can send a mode this build does not know; typed callers cannot, so it arrives as a plain string.
		const unknownMode = ["something_else"].join("");
		expect(collectionSort(unknownMode as CollectionSortMode)).toEqual({ sortBy: "createdAt", sortOrder: "desc" });
		expect(collectionSort(undefined)).toEqual({ sortBy: "createdAt", sortOrder: "desc" });
	});
});
