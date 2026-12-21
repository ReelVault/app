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
 * files. Flags that take a value consume the next argument as their value
 * (`--timeout 5000` stays per-file exactly like `--timeout=5000`); only
 * arguments that cannot be expanded (unknown paths, a value flag without its
 * value) keep the historical single-process passthrough.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Glob } from "bun";

import { mergeLcov } from "./lcov-merge";

const DEFAULT_MEMORY_MAX = "8G";
const memoryMax = process.env.TEST_MEMORY_MAX ?? DEFAULT_MEMORY_MAX;
const args = process.argv.slice(2);
// `bun test` flags that consume the following argument as their value when no
// `=` is used. Pairing them keeps the value out of the path list, so
// `--timeout 5000` isolates per file instead of silently degrading to one
// process whose paths no longer expand. The optional-value flags (`--bail`,
// `--parallel`, `--changed`) are absent on purpose: Bun does not consume a
// separate value for them, so `--bail <file>` must keep <file> a path.
const VALUE_FLAGS: ReadonlySet<string> = new Set([
	"--timeout",
	"-t",
	"--test-name-pattern",
	"--seed",
	"--retry",
	"--rerun-each",
	"--reporter",
	"--reporter-outfile",
	"--coverage-reporter",
	"--coverage-dir",
	"--max-concurrency",
	"--parallel-delay",
	"--path-ignore-patterns",
	"--shard",
	"--timings",
]);
const flags: string[] = [];
const paths: string[] = [];
let missingFlagValue = false;
for (let index = 0; index < args.length; index += 1) {
	const arg = args.at(index) ?? "";
	if (arg === "--") {
		flags.push(arg);
		paths.push(...args.slice(index + 1));
		break;
	}
	if (VALUE_FLAGS.has(arg)) {
		const value = args.at(index + 1);
		if (value === undefined || value.startsWith("-")) {
			// Let bun itself report the missing value once, in a single process.
			missingFlagValue = true;
			flags.push(arg);
		} else {
			flags.push(arg, value);
			index += 1;
		}
	} else if (arg.startsWith("-")) {
		flags.push(arg);
	} else {
		paths.push(arg);
	}
}
// Flags that describe the runner itself instead of a test run stay single-process.
const PASSTHROUGH_FLAGS: ReadonlySet<string> = new Set(["--help", "-h", "--version", "--watch"]);

const TRAILING_SLASHES = /\/+$/;
// Co-located tests under src/ run in the default suite too, not only files under tests/.
const DEFAULT_TEST_ROOTS = ["tests", "src"] as const;

function testGlobUnder(prefix: string): string {
	return `${prefix.replace(TRAILING_SLASHES, "")}/**/*.{test,spec}.{ts,tsx}`;
}

function defaultTestFiles(): string[] {
	return DEFAULT_TEST_ROOTS.flatMap((root) => [...new Glob(testGlobUnder(root)).scanSync()]).toSorted();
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
if (missingFlagValue || flags.some((flag) => PASSTHROUGH_FLAGS.has(flag))) {
	perFile = undefined;
} else if (paths.length === 0) {
	perFile = defaultTestFiles();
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

/** Value of a flag in either `--name value` or `--name=value` form. */
function flagValue(name: string): string | undefined {
	const equals = flags.find((flag) => flag.startsWith(`${name}=`));
	if (equals !== undefined) return equals.slice(name.length + 1);
	const index = flags.indexOf(name);
	return index === -1 ? undefined : flags[index + 1];
}

// Coverage needs one report per process: bun overwrites lcov.info on every run, so each
// file gets its own coverage dir and the parts are merged into the one report afterwards.
// Only the lcov reporter (explicit or default here) can be merged; anything else runs as given.
const coverageReporter = flagValue("--coverage-reporter");
const coverageDir = flagValue("--coverage-dir") ?? "coverage";
const mergeCoverage =
	perFile !== undefined &&
	perFile.length > 0 &&
	flags.includes("--coverage") &&
	(coverageReporter === undefined || coverageReporter === "lcov");
const coveragePartsDir = join(coverageDir, ".parts");

if (mergeCoverage) {
	rmSync(coveragePartsDir, { recursive: true, force: true });
}

if (perFile === undefined || perFile.length === 0) {
	process.exit(await run(args));
}

// The per-file flags without a caller-supplied coverage dir: each run overrides it.
const perFileFlags = [...flags];
if (mergeCoverage) {
	const pairIndex = perFileFlags.indexOf("--coverage-dir");
	if (pairIndex !== -1) {
		const pairValue = perFileFlags.at(pairIndex + 1);
		perFileFlags.splice(pairIndex, pairValue === undefined || pairValue.startsWith("-") ? 1 : 2);
	}
	const equalsIndex = perFileFlags.findIndex((flag) => flag.startsWith("--coverage-dir="));
	if (equalsIndex !== -1) perFileFlags.splice(equalsIndex, 1);
	if (coverageReporter === undefined) perFileFlags.push("--coverage-reporter=lcov");
}

let status = 0;
for (const [index, file] of perFile.entries()) {
	const fileFlags = mergeCoverage ? [...perFileFlags, `--coverage-dir=${join(coveragePartsDir, String(index))}`] : flags;
	if ((await run([...fileFlags, file])) !== 0) status = 1;
}

if (mergeCoverage) {
	// A failed run leaves a partial report; the coverage check stays skipped (the caller chains on success).
	if (status === 0) {
		const parts = existsSync(coveragePartsDir)
			? readdirSync(coveragePartsDir)
					.toSorted()
					.map((part) => join(coveragePartsDir, part, "lcov.info"))
					.filter((partReport) => existsSync(partReport))
					.map((partReport) => readFileSync(partReport, "utf8"))
			: [];
		mkdirSync(coverageDir, { recursive: true });
		writeFileSync(join(coverageDir, "lcov.info"), mergeLcov(parts));
	}
	rmSync(coveragePartsDir, { recursive: true, force: true });
}
process.exit(status);
