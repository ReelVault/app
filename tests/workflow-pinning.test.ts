import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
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

	test("Dependabot keeps the github-actions pins updated", () => {
		const dependabot = read(".github/dependabot.yml");
		expect(dependabot).toContain("package-ecosystem: github-actions");
		expect(dependabot).toContain("directory: /");
	});

	test("release verification checks the tag is on main and publish uses the release environment", () => {
		const release = read(".github/workflows/release.yml");
		expect(release).toContain('git fetch --no-tags origin "+refs/heads/main:refs/remotes/origin/main"');
		expect(release).toContain('git merge-base --is-ancestor "$(git rev-parse HEAD)" origin/main');
		expect(release).toContain("environment: release");
	});
});
