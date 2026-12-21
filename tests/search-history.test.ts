import { describe, expect, test } from "bun:test";

import {
	addSearchQuery,
	MAX_SEARCH_HISTORY,
	migrateSearchHistoryState,
	removeSearchQuery,
} from "../src/common/features/search/search-history";

describe("search history", () => {
	test("puts the newest query first", () => {
		expect(addSearchQuery(["alien"], "dune")).toEqual(["dune", "alien"]);
	});

	test("moves a repeated query to the front without duplicating it, ignoring case", () => {
		expect(addSearchQuery(["dune", "Alien"], "alien")).toEqual(["alien", "dune"]);
	});

	test("ignores queries that are too short and trims spaces", () => {
		expect(addSearchQuery(["dune"], " a ")).toEqual(["dune"]);
		expect(addSearchQuery([], "  hail   mary ")).toEqual(["hail mary"]);
	});

	test("keeps only the most recent entries", () => {
		const full = Array.from({ length: MAX_SEARCH_HISTORY }, (_, index) => `query ${index}`);
		const next = addSearchQuery(full, "fresh");

		expect(next).toHaveLength(MAX_SEARCH_HISTORY);
		expect(next[0]).toBe("fresh");
		expect(next).not.toContain(`query ${MAX_SEARCH_HISTORY - 1}`);
	});

	test("removes an entry case-insensitively", () => {
		expect(removeSearchQuery(["Dune", "alien"], "dune")).toEqual(["alien"]);
	});
});

describe("migrateSearchHistoryState", () => {
	test("keeps string queries and drops everything else", () => {
		expect(migrateSearchHistoryState({ byProfile: { p1: ["dune", 42, null], p2: "not-an-array", p3: [] } })).toEqual({
			byProfile: { p1: ["dune"], p3: [] },
		});
	});

	test("defaults to an empty history for a malformed persisted state", () => {
		expect(migrateSearchHistoryState(undefined)).toEqual({ byProfile: {} });
		expect(migrateSearchHistoryState({ byProfile: ["dune"] })).toEqual({ byProfile: {} });
		expect(migrateSearchHistoryState("search-history")).toEqual({ byProfile: {} });
	});

	test("caps migrated histories at the maximum length", () => {
		const history = Array.from({ length: MAX_SEARCH_HISTORY + 5 }, (_, index) => `query ${index}`);
		expect(migrateSearchHistoryState({ byProfile: { p1: history } }).byProfile.p1).toHaveLength(MAX_SEARCH_HISTORY);
	});
});
