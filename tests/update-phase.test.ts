import { describe, expect, test } from "bun:test";

import type { AppRelease } from "@/common/features/app-update/release";
import { updatePhaseSize, updateProgressPercent } from "@/common/features/app-update/update-phase";
import type { UpdatePhase } from "@/common/features/app-update/update-store";

const release: AppRelease = {
	version: "0.3.0",
	releaseUrl: "https://example.test/release",
	apkUrl: "https://example.test/app.apk",
	apkName: "app.apk",
	apkSize: 1_000,
	apkDigest: "sha256:00",
	notes: "",
	publishedAt: undefined,
};

describe("update phase helpers", () => {
	test("clamps download progress to the 0-100 range", () => {
		const downloading: UpdatePhase = { status: "downloading", release, bytesWritten: 250, totalBytes: 1_000 };
		expect(updateProgressPercent(downloading)).toBe(25);
		expect(updateProgressPercent({ ...downloading, bytesWritten: 2_000 })).toBe(100);
		expect(updateProgressPercent({ ...downloading, totalBytes: 0 })).toBe(0);
	});

	test("reads the size from each phase that has one", () => {
		expect(updatePhaseSize({ status: "downloading", release, bytesWritten: 1, totalBytes: 1_000 })).toBe(1_000);
		expect(updatePhaseSize({ status: "verifying", release, totalBytes: 1_000 })).toBe(1_000);
		expect(updatePhaseSize({ status: "ready", release, fileUri: "file://app.apk", size: 1_000 })).toBe(1_000);
		expect(updatePhaseSize({ status: "available", release })).toBeUndefined();
	});
});
