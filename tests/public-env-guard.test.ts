import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { Glob } from "bun";

/**
 * `EXPO_PUBLIC_*` values are inlined into the shipped JavaScript bundle, so a secret
 * under that prefix is published with the app. This guard enumerates every public
 * name the source reads and refuses an unlisted one or one that reads like a secret.
 * Adding a name here is the explicit review step; a secret-sounding name is never
 * allowed, allowlisted or not.
 */
const ALLOWED_PUBLIC_ENV = new Set(["EXPO_PUBLIC_ALLOW_INSECURE_HTTP", "EXPO_PUBLIC_UPDATE_API_URL", "EXPO_PUBLIC_UPDATE_REPOSITORY"]);
const BANNED_NAME_PART = /SECRET|TOKEN|PASSWORD|PRIVATE|KEY/;
const PUBLIC_ENV_NAME = /EXPO_PUBLIC_[A-Z0-9_]+/g;

function publicEnvNamesInSource(): Set<string> {
	const names = new Set<string>();
	for (const file of new Glob("src/**/*.{ts,tsx}").scanSync()) {
		const source = readFileSync(file, "utf8");
		for (const match of source.matchAll(PUBLIC_ENV_NAME)) names.add(match[0]);
	}
	return names;
}

describe("EXPO_PUBLIC_ env guard", () => {
	test("every public env name read by the app is explicitly allowlisted", () => {
		const unlisted = [...publicEnvNamesInSource()].filter((name) => !ALLOWED_PUBLIC_ENV.has(name));
		expect(unlisted).toEqual([]);
	});

	test("no public env name reads like a secret", () => {
		const suspicious = [...publicEnvNamesInSource()].filter((name) => BANNED_NAME_PART.test(name));
		expect(suspicious).toEqual([]);
	});

	test("the allowlist has no stale entries", () => {
		const used = publicEnvNamesInSource();
		expect([...ALLOWED_PUBLIC_ENV].filter((name) => !used.has(name))).toEqual([]);
	});
});
