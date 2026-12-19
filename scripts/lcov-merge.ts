/**
 * Line-coverage merging for the per-file test runs: the suite runs one process per
 * test file (see test-memory-guard.ts) and bun writes a complete lcov report per
 * process, overwriting the previous one. Each part therefore gets its own coverage
 * directory and this module folds them back into one report.
 *
 * Only line records are merged (`DA`/`LF`/`LH`): the app floor is a line floor, and
 * function/branch records from a single process would be incomplete or wrong after
 * the union. Hits per line take the maximum across parts, which is what a line
 * executed in any one part means.
 */

type FileLines = Map<number, number>;

const LINE_BREAK = /\r?\n/;

function parseLineRecords(lcov: string): Map<string, FileLines> {
	const files = new Map<string, FileLines>();
	let byLine = new Map<number, number>();
	let inRecord = false;
	for (const rawLine of lcov.split(LINE_BREAK)) {
		if (rawLine.startsWith("SF:")) {
			const file = rawLine.slice("SF:".length).trim();
			byLine = files.get(file) ?? new Map<number, number>();
			files.set(file, byLine);
			inRecord = true;
			continue;
		}
		if (rawLine === "end_of_record") {
			inRecord = false;
			continue;
		}
		if (!(inRecord && rawLine.startsWith("DA:"))) continue;
		const separator = rawLine.indexOf(",", "DA:".length);
		if (separator === -1) continue;
		const line = Number.parseInt(rawLine.slice("DA:".length, separator), 10);
		const hits = Number.parseInt(rawLine.slice(separator + 1), 10);
		if (!(Number.isFinite(line) && Number.isFinite(hits))) continue;
		byLine.set(line, Math.max(byLine.get(line) ?? 0, hits));
	}
	return files;
}

/** One canonical lcov report from any number of per-process parts; empty input gives an empty report. */
export function mergeLcov(parts: readonly string[]): string {
	const files = new Map<string, FileLines>();
	for (const part of parts) {
		for (const [file, lines] of parseLineRecords(part)) {
			const merged = files.get(file) ?? new Map<number, number>();
			for (const [line, hits] of lines) merged.set(line, Math.max(merged.get(line) ?? 0, hits));
			files.set(file, merged);
		}
	}
	const records: string[] = [];
	for (const [file, lines] of [...files].toSorted(([left], [right]) => left.localeCompare(right))) {
		const entries = [...lines].toSorted(([left], [right]) => left - right);
		const covered = entries.filter(([, hits]) => hits > 0).length;
		records.push(
			[
				"TN:",
				`SF:${file}`,
				...entries.map(([line, hits]) => `DA:${line},${hits}`),
				`LF:${entries.length}`,
				`LH:${covered}`,
				"end_of_record",
			].join("\n"),
		);
	}
	return records.length === 0 ? "" : `${records.join("\n")}\n`;
}

export interface LineCoverage {
	covered: number;
	total: number;
	percent: number;
}

/** Total line coverage of a report; a report with no line records is 0 of 0 (the caller decides it is an error). */
export function lineCoverage(lcov: string): LineCoverage {
	let covered = 0;
	let total = 0;
	for (const lines of parseLineRecords(lcov).values()) {
		for (const hits of lines.values()) {
			total += 1;
			if (hits > 0) covered += 1;
		}
	}
	return { covered, total, percent: total === 0 ? 0 : (covered / total) * 100 };
}
