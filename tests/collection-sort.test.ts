import { describe, expect, test } from "bun:test";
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
		expect(collectionSort("something_else")).toEqual({ sortBy: "createdAt", sortOrder: "desc" });
		expect(collectionSort(undefined)).toEqual({ sortBy: "createdAt", sortOrder: "desc" });
	});
});
