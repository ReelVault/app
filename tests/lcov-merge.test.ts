import { describe, expect, test } from "bun:test";

import { lineCoverage, mergeLcov } from "../scripts/lcov-merge";

function part(file: string, lines: Array<[number, number]>): string {
	const covered = lines.filter(([, hits]) => hits > 0).length;
	return [
		"TN:",
		`SF:${file}`,
		...lines.map(([line, hits]) => `DA:${line},${hits}`),
		`LF:${lines.length}`,
		`LH:${covered}`,
		"end_of_record",
	].join("\n");
}

describe("mergeLcov", () => {
	test("unions the lines of one file across parts and takes the highest hit count", () => {
		const merged = mergeLcov([
			part("src/a.ts", [
				[1, 1],
				[2, 0],
			]),
			part("src/a.ts", [
				[2, 3],
				[5, 1],
			]),
		]);

		expect(merged).toBe(["TN:", "SF:src/a.ts", "DA:1,1", "DA:2,3", "DA:5,1", "LF:3", "LH:3", "end_of_record", ""].join("\n"));
	});

	test("keeps every file, sorted, with its own counts", () => {
		const merged = mergeLcov([
			part("src/z.ts", [[1, 1]]),
			part("src/a.ts", [
				[1, 0],
				[2, 1],
			]),
		]);

		expect(merged).toBe(
			[
				"TN:",
				"SF:src/a.ts",
				"DA:1,0",
				"DA:2,1",
				"LF:2",
				"LH:1",
				"end_of_record",
				"TN:",
				"SF:src/z.ts",
				"DA:1,1",
				"LF:1",
				"LH:1",
				"end_of_record",
				"",
			].join("\n"),
		);
	});

	test("keeps only line records: function, branch and summary records of a part are dropped and recomputed", () => {
		const withExtras = [
			"TN:",
			"SF:src/a.ts",
			"FN:1,doThing",
			"FNF:1",
			"FNH:0",
			"DA:1,1",
			"BRDA:1,0,0,1",
			"LF:1",
			"LH:0",
			"end_of_record",
		].join("\n");

		const merged = mergeLcov([withExtras]);

		expect(merged).toContain("LF:1");
		expect(merged).toContain("LH:1");
		expect(merged).not.toContain("FN:");
		expect(merged).not.toContain("BRDA:");
	});

	test("ignores malformed line records and an empty input is an empty report", () => {
		const malformed = ["TN:", "SF:src/a.ts", "DA:not-a-number,2", "DA:3", "end_of_record"].join("\n");

		expect(mergeLcov([malformed])).toBe(["TN:", "SF:src/a.ts", "LF:0", "LH:0", "end_of_record", ""].join("\n"));
		expect(mergeLcov([])).toBe("");
	});
});

describe("lineCoverage", () => {
	test("counts covered lines over the merged report", () => {
		const summary = lineCoverage(
			mergeLcov([
				part("src/a.ts", [
					[1, 1],
					[2, 0],
					[3, 4],
				]),
				part("src/b.ts", [[1, 0]]),
			]),
		);

		expect(summary).toEqual({ covered: 2, total: 4, percent: 50 });
	});

	test("an empty report has no lines", () => {
		expect(lineCoverage("")).toEqual({ covered: 0, total: 0, percent: 0 });
	});
});
