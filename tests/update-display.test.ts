import { describe, expect, mock, test } from "bun:test";

import type { AppRelease } from "@/common/features/app-update/release";
import type { UpdatePhase } from "@/common/features/app-update/update-store";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { updateStatusCardModel } = await import("@/common/features/app-update/update-display");

const release: AppRelease = {
	version: "0.3.0",
	releaseUrl: "https://example.test/release",
	apkUrl: "https://example.test/app.apk",
	apkName: "app.apk",
	apkSize: 125_829_120,
	apkDigest: "sha256:00",
	notes: "",
	publishedAt: undefined,
};

const installedVersion = "0.2.0";

describe("updateStatusCardModel sizes", () => {
	test("shows the size only as downloadingSizeLabel while downloading", () => {
		const phase: UpdatePhase = { status: "downloading", release, bytesWritten: 62_914_560, totalBytes: 125_829_120 };
		const card = updateStatusCardModel(release, installedVersion, phase);
		expect(card.sizeLabel).toBeUndefined();
		expect(card.downloadingSizeLabel).toBeDefined();
	});

	test("keeps the size in sizeLabel while verifying, with the same formatted value", () => {
		const downloading: UpdatePhase = { status: "downloading", release, bytesWritten: 0, totalBytes: 125_829_120 };
		const verifying: UpdatePhase = { status: "verifying", release, totalBytes: 125_829_120 };
		const downloadingCard = updateStatusCardModel(release, installedVersion, downloading);
		const verifyingCard = updateStatusCardModel(release, installedVersion, verifying);
		expect(verifyingCard.sizeLabel).toBeDefined();
		expect(verifyingCard.downloadingSizeLabel).toBeUndefined();
		expect(verifyingCard.sizeLabel).toBe(downloadingCard.downloadingSizeLabel);
	});

	test("shows the downloaded file size in sizeLabel when ready", () => {
		const phase: UpdatePhase = { status: "ready", release, fileUri: "file://app.apk", size: 125_829_120 };
		const card = updateStatusCardModel(release, installedVersion, phase);
		expect(card.sizeLabel).toBeDefined();
		expect(card.downloadingSizeLabel).toBeUndefined();
	});
});
