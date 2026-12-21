import { describe, expect, test } from "bun:test";

import { applyReleaseSigning } from "../plugins/with-release-signing";

const BUILD_GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}
`;

describe("applyReleaseSigning", () => {
	test("wires release signing to the release build type only", () => {
		const result = applyReleaseSigning(BUILD_GRADLE);
		expect(result).toContain("signingConfig signingConfigs.release");
		expect(result.match(/signingConfig signingConfigs\.debug/g)).toHaveLength(1);
	});

	test("reads release signing from Gradle properties with no debug fallback", () => {
		const result = applyReleaseSigning(BUILD_GRADLE);
		expect(result).toContain("findProperty('RELEASE_STORE_FILE')");
		expect(result).toContain("findProperty('RELEASE_STORE_PASSWORD')");
		expect(result).toContain("findProperty('RELEASE_KEY_ALIAS')");
		expect(result).toContain("findProperty('RELEASE_KEY_PASSWORD')");
		expect(result).not.toContain("?: 'debug.keystore'");
		expect(result).not.toContain("?: 'android'");
		expect(result).not.toContain("?: 'androiddebugkey'");
	});

	test("fails release builds loudly when signing properties are missing", () => {
		const result = applyReleaseSigning(BUILD_GRADLE);
		expect(result).toContain("GradleException");
		expect(result).toContain("ORG_GRADLE_PROJECT_RELEASE_STORE_FILE");
		expect(result).toContain("ORG_GRADLE_PROJECT_RELEASE_STORE_PASSWORD");
		expect(result).toContain("ORG_GRADLE_PROJECT_RELEASE_KEY_ALIAS");
		expect(result).toContain("ORG_GRADLE_PROJECT_RELEASE_KEY_PASSWORD");
		expect(result).toContain("contains('release')");
	});

	test("populates the release signing config only from the configured properties", () => {
		const result = applyReleaseSigning(BUILD_GRADLE);
		expect(result).toContain("storeFile(file(releaseStoreFile.toString()))");
		expect(result).toContain("storePassword(releaseStorePassword.toString())");
		expect(result).toContain("keyAlias(releaseKeyAlias.toString())");
		expect(result).toContain("keyPassword(releaseKeyPassword.toString())");
	});

	test("is idempotent", () => {
		const once = applyReleaseSigning(BUILD_GRADLE);
		expect(applyReleaseSigning(once)).toBe(once);
	});

	test("throws when the signingConfigs block is missing", () => {
		expect(() => applyReleaseSigning("android {\n}\n")).toThrow("signingConfigs block not found");
	});

	test("throws when the release build type is missing", () => {
		const withoutRelease = BUILD_GRADLE.replace("        release {\n            signingConfig signingConfigs.debug\n        }\n", "");
		expect(() => applyReleaseSigning(withoutRelease)).toThrow("release buildType not found");
	});
});
