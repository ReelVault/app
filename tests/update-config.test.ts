import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { resolveUpdateConfig } from "@/common/features/app-update/release";

describe("resolveUpdateConfig", () => {
	test("module scope reads direct process.env member expressions so Expo can inline them in production", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/common/features/app-update/release.ts"), "utf8");

		expect(source).toContain("process.env.EXPO_PUBLIC_UPDATE_REPOSITORY");
		expect(source).toContain("process.env.EXPO_PUBLIC_UPDATE_API_URL");
		expect(source).not.toContain("resolveUpdateConfig()");
	});

	test("defaults to the ReelVault/app GitHub release endpoints", () => {
		expect(resolveUpdateConfig({})).toEqual({
			repository: "ReelVault/app",
			latestReleaseApiUrl: "https://api.github.com/repos/ReelVault/app/releases/latest",
			latestReleasePageUrl: "https://github.com/ReelVault/app/releases/latest",
		});
		expect(resolveUpdateConfig({ EXPO_PUBLIC_UPDATE_REPOSITORY: "  ", EXPO_PUBLIC_UPDATE_API_URL: "" }).repository).toBe("ReelVault/app");
	});

	test("accepts a valid owner/repo override and derives both URLs from it", () => {
		expect(resolveUpdateConfig({ EXPO_PUBLIC_UPDATE_REPOSITORY: " owner-1/repo.test " })).toEqual({
			repository: "owner-1/repo.test",
			latestReleaseApiUrl: "https://api.github.com/repos/owner-1/repo.test/releases/latest",
			latestReleasePageUrl: "https://github.com/owner-1/repo.test/releases/latest",
		});
	});

	test("ignores a malformed repository value and keeps the default", () => {
		for (const value of ["owner", "owner/repo/extra", "owner/", "/repo", "../repo", "owner/..", "owner/repo with space"]) {
			expect(resolveUpdateConfig({ EXPO_PUBLIC_UPDATE_REPOSITORY: value }).repository).toBe("ReelVault/app");
		}
	});

	test("accepts an HTTPS API URL override", () => {
		expect(
			resolveUpdateConfig({
				EXPO_PUBLIC_UPDATE_REPOSITORY: "owner/repo",
				EXPO_PUBLIC_UPDATE_API_URL: "https://releases.example.test/latest.json?channel=stable",
			}).latestReleaseApiUrl,
		).toBe("https://releases.example.test/latest.json?channel=stable");
	});

	test("rejects a non-HTTPS, malformed or credential-bearing API URL and falls back to the repository default", () => {
		const base = { EXPO_PUBLIC_UPDATE_REPOSITORY: "owner/repo" };
		for (const value of [
			"http://releases.example.test/latest.json",
			"ftp://releases.example.test/latest.json",
			"not a url",
			"https://user:pass@releases.example.test/latest.json",
		]) {
			expect(resolveUpdateConfig({ ...base, EXPO_PUBLIC_UPDATE_API_URL: value }).latestReleaseApiUrl).toBe(
				"https://api.github.com/repos/owner/repo/releases/latest",
			);
		}
	});
});
