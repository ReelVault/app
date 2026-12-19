import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPO_ROOT = join(import.meta.dir, "..");
const GUARD_SCRIPT = join(REPO_ROOT, "scripts", "test-memory-guard.ts");
const FILES = ["tests/cookie-jar.test.ts", "tests/announcement-dismissal.test.ts"];

function runGuard(extraArgs: string[], files = FILES, cwd = REPO_ROOT): { status: number | null; output: string } {
	const result = spawnSync("bun", [GUARD_SCRIPT, ...files, ...extraArgs], {
		cwd,
		encoding: "utf8",
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe("test-memory-guard argument parsing", () => {
	test("a flag with a separate value keeps the per-file runs", () => {
		const { status, output } = runGuard(["--timeout", "5000"]);

		expect(status).toBe(0);
		// One summary per file proves the files ran in separate processes; a single
		// "across 2 files" summary would mean the guard silently degraded to one process.
		expect(output.match(/across 1 file/g)).toHaveLength(2);
		expect(output).not.toContain("across 2 files");
	}, 30_000);

	test("the short test-name-pattern flag with a separate value keeps the per-file runs", () => {
		// Matches at least one test in each file; a pattern matching nothing in a file exits 1.
		const { status, output } = runGuard(["-t", "cookie|announcement"]);

		expect(status).toBe(0);
		expect(output.match(/across 1 file/g)).toHaveLength(2);
		expect(output).not.toContain("across 2 files");
	}, 30_000);

	test("the coverage reporter flag with a separate value keeps the per-file runs", () => {
		const { status, output } = runGuard(["--coverage-reporter", "lcov"]);

		expect(status).toBe(0);
		expect(output.match(/across 1 file/g)).toHaveLength(2);
		expect(output).not.toContain("across 2 files");
	}, 30_000);

	test("the default discovery runs co-located src tests together with tests/", () => {
		const workspace = mkdtempSync(join(tmpdir(), "reelvault-guard-"));
		try {
			mkdirSync(join(workspace, "tests"), { recursive: true });
			mkdirSync(join(workspace, "src"), { recursive: true });
			writeFileSync(join(workspace, "tests", "sample.test.ts"), 'test("tests file", () => expect(1).toBe(1));\n');
			writeFileSync(join(workspace, "src", "colocated.test.ts"), 'test("src file", () => expect(1).toBe(1));\n');

			const { status, output } = runGuard([], [], workspace);

			expect(status).toBe(0);
			expect(output.match(/across 1 file/g)).toHaveLength(2);
		} finally {
			rmSync(workspace, { recursive: true, force: true });
		}
	}, 30_000);
});
