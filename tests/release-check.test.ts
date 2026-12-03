import { describe, expect, test } from "bun:test";
import { checkRelease } from "../scripts/release-check";

describe("checkRelease", () => {
	test("accepts a bumped version tagged for the first time", () => {
		expect(checkRelease({ tag: "v0.2.0", packageVersion: "0.2.0", existingTags: ["v0.1.0", "v0.2.0"] })).toEqual([]);
	});

	test("accepts the first release when no earlier tags exist", () => {
		expect(checkRelease({ tag: "v0.1.0", packageVersion: "0.1.0", existingTags: ["v0.1.0"] })).toEqual([]);
	});

	test("rejects a tag that does not match package.json", () => {
		const errors = checkRelease({ tag: "v0.3.0", packageVersion: "0.2.0", existingTags: ["v0.2.0", "v0.3.0"] });
		expect(errors).toHaveLength(1);
		expect(errors[0]).toContain("package.json has version 0.2.0");
	});

	test("rejects a version older than the latest release", () => {
		const errors = checkRelease({ tag: "v0.2.0", packageVersion: "0.2.0", existingTags: ["v0.2.0", "v0.2.0"] });
		expect(errors).toEqual([]);
		const older = checkRelease({ tag: "v0.1.0", packageVersion: "0.1.0", existingTags: ["v0.1.0", "v0.2.0"] });
		expect(older).toEqual(["v0.1.0 is not newer than the latest existing release v0.2.0. Bump the version."]);
	});

	test("compares versions numerically against the highest earlier tag", () => {
		expect(checkRelease({ tag: "v0.10.0", packageVersion: "0.10.0", existingTags: ["v0.9.0", "v0.10.0"] })).toEqual([]);
		const errors = checkRelease({ tag: "v0.9.1", packageVersion: "0.9.1", existingTags: ["v0.10.0", "v0.9.1"] });
		expect(errors.length).toBe(1);
	});

	test("rejects tags that are not plain semver with a v prefix", () => {
		for (const tag of ["0.2.0", "v0.2", "v0.2.0-beta", "release-0.2.0"]) {
			const errors = checkRelease({ tag, packageVersion: "0.2.0", existingTags: [] });
			expect(errors).toEqual([`Tag "${tag}" must look like v<MAJOR>.<MINOR>.<PATCH>.`]);
		}
	});
});
