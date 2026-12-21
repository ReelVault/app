import { describe, expect, test } from "bun:test";

import { applyDevBuildIdentity } from "../plugins/with-dev-build-identity";

const BUILD_GRADLE = `android {
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            minifyEnabled true
        }
    }
}
`;

describe("applyDevBuildIdentity", () => {
	test("adds the dev suffix and app name to the debug build type", () => {
		const result = applyDevBuildIdentity(BUILD_GRADLE);
		expect(result).toContain('debug {\n        applicationIdSuffix ".dev"\n        resValue "string", "app_name", "ReelVault Dev"\n');
		expect(result.match(/applicationIdSuffix/g)).toHaveLength(1);
	});

	test("is idempotent", () => {
		const once = applyDevBuildIdentity(BUILD_GRADLE);
		expect(applyDevBuildIdentity(once)).toBe(once);
	});

	test("throws when the debug build type format changed", () => {
		const reformatted = BUILD_GRADLE.replace("    buildTypes {\n        debug {\n", "    buildTypes { debug {\n");
		expect(() => applyDevBuildIdentity(reformatted)).toThrow("debug buildType not found");
	});

	test("throws when the debug build type is missing", () => {
		expect(() => applyDevBuildIdentity("android {\n}\n")).toThrow("debug buildType not found");
	});

	test("an applicationIdSuffix elsewhere does not suppress the dev identity", () => {
		const withReleaseSuffix = BUILD_GRADLE.replace("        release {\n", '        release {\n            applicationIdSuffix ".prod"\n');
		const result = applyDevBuildIdentity(withReleaseSuffix);
		expect(result).toContain('applicationIdSuffix ".dev"');
		expect(result).toContain('applicationIdSuffix ".prod"');
	});
});
