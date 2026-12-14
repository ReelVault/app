#!/usr/bin/env bun

/**
 * Runs `bun test` under a cgroup memory cap on Linux, with swap disabled for the
 * scope, so one runaway test file kills only the test run instead of exhausting
 * the machine's RAM and swap. Falls back to a plain run when user systemd is
 * unavailable (CI containers, macOS, Windows).
 *
 * Default cap: 8G. Override with TEST_MEMORY_MAX (systemd size syntax, e.g. 12G).
 *
 * Each test file runs in its own process: Bun shares one module registry and
 * one `globalThis` across files in a single run, so files that install
 * different `expo-*` module mocks, locales or fetch implementations would
 * otherwise freeze whichever version loaded first for the rest of the suite.
 * File arguments, directories and glob patterns are expanded to a file list
 * and run one process per file; flags travel with each per-file run, so e.g.
 * `--randomize` shuffles within a file instead of breaking isolation across
 * files. Arguments that cannot be expanded (unknown paths, separate flag
 * values) keep the historical single-process passthrough.
 */

import { statSync } from "node:fs";
import { Glob } from "bun";

const DEFAULT_MEMORY_MAX = "8G";
const memoryMax = process.env.TEST_MEMORY_MAX ?? DEFAULT_MEMORY_MAX;
const args = process.argv.slice(2);
const flags = args.filter((arg) => arg.startsWith("-"));
const paths = args.filter((arg) => !arg.startsWith("-"));
// Flags that describe the runner itself instead of a test run stay single-process.
const PASSTHROUGH_FLAGS: ReadonlySet<string> = new Set(["--help", "-h", "--version", "--watch"]);

const TRAILING_SLASHES = /\/+$/;

function testGlobUnder(prefix: string): string {
	return `${prefix.replace(TRAILING_SLASHES, "")}/**/*.{test,spec}.{ts,tsx}`;
}

function expandPath(arg: string): string[] | undefined {
	if (arg.includes("*") || arg.includes("?") || arg.includes("[")) {
		const matched = [...new Glob(arg).scanSync()].toSorted();
		return matched.length > 0 ? matched : undefined;
	}
	let stat: ReturnType<typeof statSync>;
	try {
		stat = statSync(arg);
	} catch {
		return undefined;
	}
	if (stat.isFile()) return [arg];
	if (stat.isDirectory()) return [...new Glob(testGlobUnder(arg)).scanSync()].toSorted();
	return undefined;
}

let perFile: string[] | undefined;
if (flags.some((flag) => PASSTHROUGH_FLAGS.has(flag))) {
	perFile = undefined;
} else if (paths.length === 0) {
	perFile = [...new Glob(testGlobUnder("tests")).scanSync()].toSorted();
} else {
	perFile = [];
	for (const path of paths) {
		const expanded = expandPath(path);
		if (expanded === undefined) {
			perFile = undefined;
			break;
		}
		perFile.push(...expanded);
	}
	if (perFile !== undefined) perFile = [...new Set(perFile)];
}

async function canCapMemory(): Promise<boolean> {
	if (process.platform !== "linux" || Bun.which("systemd-run") === null) return false;

	const probe = Bun.spawn(
		["systemd-run", "--user", "--scope", "--quiet", "-p", `MemoryMax=${memoryMax}`, "-p", "MemorySwapMax=0", "--", "true"],
		{
			stdout: "ignore",
			stderr: "ignore",
		},
	);

	return (await probe.exited) === 0;
}

const capped = await canCapMemory();

function commandFor(testArgs: string[]): string[] {
	const testCommand = ["bun", "test", ...testArgs];
	return capped
		? ["systemd-run", "--user", "--scope", "--quiet", "-p", `MemoryMax=${memoryMax}`, "-p", "MemorySwapMax=0", "--", ...testCommand]
		: testCommand;
}

async function run(testArgs: string[]): Promise<number> {
	const testRun = Bun.spawn(commandFor(testArgs), { stdio: ["inherit", "inherit", "inherit"] });
	const exitCode = await testRun.exited;
	if (capped && exitCode !== 0) {
		console.error(
			`[test-memory-guard] exited with ${exitCode} under MemoryMax=${memoryMax} (swap disabled). Exit 137/143 means the cap was hit: raise TEST_MEMORY_MAX if the suite legitimately needs more.`,
		);
	}
	return exitCode;
}

if (perFile === undefined || perFile.length === 0) {
	process.exit(await run(args));
}

let status = 0;
for (const file of perFile) {
	if ((await run([...flags, file])) !== 0) status = 1;
}
process.exit(status);
