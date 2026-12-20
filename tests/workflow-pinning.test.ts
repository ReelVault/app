import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

function read(relativePath: string): string {
	return readFileSync(join(ROOT, relativePath), "utf8");
}

const PINNED_ACTION = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?@[0-9a-f]{40}(?:\s+#\s+v\d+)?$/;
const USES_LINE = /^\s*(?:- )?uses:\s*(.+?)\s*$/;

describe("GitHub Actions pinning", () => {
	test("every external action in app workflows is pinned to a full commit SHA", () => {
		const violations: string[] = [];
		for (const file of readdirSync(join(ROOT, ".github/workflows")).filter((name) => name.endsWith(".yml"))) {
			const lines = read(join(".github/workflows", file)).split("\n");
			for (const line of lines) {
				const match = USES_LINE.exec(line);
				if (match === null) continue;
				const value = match[1] ?? "";
				if (value.startsWith("./")) continue;
				if (!PINNED_ACTION.test(value)) violations.push(`${file}: ${value}`);
			}
		}
		expect(violations).toEqual([]);
	});

	test("Dependabot version-update PRs are disabled", () => {
		expect(existsSync(join(ROOT, ".github/dependabot.yml"))).toBe(false);
	});

	test("release verification checks the tag is on main and publish uses the release environment", () => {
		const release = read(".github/workflows/release.yml");
		expect(release).toContain('git fetch --no-tags origin "+refs/heads/main:refs/remotes/origin/main"');
		expect(release).toContain('git merge-base --is-ancestor "$(git rev-parse HEAD)" origin/main');
		expect(release).toContain("environment: release");
	});

	test("CI runs gitleaks and the high-level dependency audit, and a pinned CodeQL workflow exists", () => {
		const ci = read(".github/workflows/ci.yml");
		expect(ci).toContain("gitleaks");
		expect(ci).toContain("sha256sum -c -");
		expect(ci).toContain("bun audit --audit-level=high");
		const codeql = read(".github/workflows/codeql.yml");
		expect(codeql).toContain("languages: javascript-typescript");
		expect(codeql).toContain("github/codeql-action/init@");
		expect(codeql).toContain("github/codeql-action/analyze@");
		expect(codeql).toContain("security-events: write");
	});
});
