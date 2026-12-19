#!/usr/bin/env bun
import { lineCoverage } from "./lcov-merge";

/**
 * The app line-coverage floor, a ratchet against erosion rather than a target:
 * ~82% measured when the decision was recorded (DECISIONS-testing.md, 24-F-11).
 */
const FLOOR_PERCENT = 75;

const path = process.argv[2] ?? "coverage/lcov.info";
const report = Bun.file(path);
if (!(await report.exists())) {
	console.error(`[coverage-check] ${path} not found - run \`bun run coverage\` first.`);
	process.exit(1);
}
const summary = lineCoverage(await report.text());
if (summary.total === 0) {
	console.error(`[coverage-check] ${path} has no line records.`);
	process.exit(1);
}
const percent = summary.percent.toFixed(2);
if (summary.percent < FLOOR_PERCENT) {
	console.error(
		`[coverage-check] line coverage ${percent}% is below the ${FLOOR_PERCENT}% floor (${summary.covered}/${summary.total} lines).`,
	);
	process.exit(1);
}
process.stdout.write(`[coverage-check] line coverage ${percent}% (floor ${FLOOR_PERCENT}%, ${summary.covered}/${summary.total} lines).\n`);
