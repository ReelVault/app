import { describe, expect, test } from "bun:test";

import { hasEnoughSpace, isDownloadedFileValid, normalizeSha256Digest } from "@/common/features/app-update/policy";

const MEGABYTE = 1024 * 1024;

describe("hasEnoughSpace", () => {
	test("accepts a download when the free space covers the APK plus the margin", () => {
		expect(hasEnoughSpace(100 * MEGABYTE, 40 * MEGABYTE)).toBe(true);
	});

	test("rejects a download when the APK does not fit", () => {
		expect(hasEnoughSpace(40 * MEGABYTE, 40 * MEGABYTE)).toBe(false);
	});

	test("skips the check when the APK size is unknown", () => {
		expect(hasEnoughSpace(0, undefined)).toBe(true);
	});
});

describe("isDownloadedFileValid", () => {
	test("matches the expected APK size", () => {
		expect(isDownloadedFileValid(41_000, 41_000)).toBe(true);
		expect(isDownloadedFileValid(40_000, 41_000)).toBe(false);
	});

	test("only requires a non-empty file when the size is unknown", () => {
		expect(isDownloadedFileValid(1, undefined)).toBe(true);
		expect(isDownloadedFileValid(0, undefined)).toBe(false);
	});
});

describe("normalizeSha256Digest", () => {
	const hash = "57b2492e7f6ee2c816ac806aeb3f820cc686d649a6af02f96af86555b534e1c7";

	test("accepts the GitHub avatar digest format", () => {
		expect(normalizeSha256Digest(`sha256:${hash}`)).toBe(hash);
		expect(normalizeSha256Digest(`SHA256:${hash.toUpperCase()}`)).toBe(hash);
	});

	test("ignores other algorithms and malformed values", () => {
		expect(normalizeSha256Digest("md5:d41d8cd98f00b204e9800998ecf8427e")).toBeUndefined();
		expect(normalizeSha256Digest("sha256:not-a-hash")).toBeUndefined();
		expect(normalizeSha256Digest(undefined)).toBeUndefined();
	});
});
