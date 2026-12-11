import { describe, expect, mock, test } from "bun:test";

const digestByUri = new Map<string, string>();
const deletedUris: string[] = [];

await mock.module("expo-file-system", () => {
	class FakeDirectory {
		readonly uri: string;

		constructor(_parent: unknown, name?: string) {
			this.uri = `file:///cache/${name ?? ""}`;
		}
	}

	class FakeFile {
		readonly uri: string;

		constructor(uri: string) {
			this.uri = uri;
		}

		get exists(): boolean {
			return true;
		}

		get size(): number {
			return 0;
		}

		digest(): Promise<string> {
			return Promise.resolve(digestByUri.get(this.uri) ?? "");
		}

		delete(): void {
			deletedUris.push(this.uri);
		}
	}

	return {
		Directory: FakeDirectory,
		File: FakeFile,
		Paths: { cache: "file:///cache", document: "file:///documents", availableDiskSpace: Number.MAX_SAFE_INTEGER },
	};
});

const { File } = await import("expo-file-system");
const { verifyUpdateAsync } = await import("@/common/features/app-update/download");

const APK_URI = "file:///cache/app-updates/ReelVault-0.4.0.apk";
const HEX = "0123456789abcdef".repeat(4);

function releaseWithDigest(apkDigest: string | undefined) {
	return {
		version: "0.4.0",
		releaseUrl: "https://example.test/releases/v0.4.0",
		apkUrl: "https://example.test/ReelVault-0.4.0.apk",
		apkName: "ReelVault-0.4.0.apk",
		apkSize: undefined,
		apkDigest,
		notes: "",
		publishedAt: undefined,
	};
}

describe("verifyUpdateAsync", () => {
	test("accepts an APK whose SHA-256 matches the release digest", async () => {
		digestByUri.set(APK_URI, HEX);
		deletedUris.length = 0;
		await verifyUpdateAsync(new File(APK_URI), releaseWithDigest(`sha256:${HEX}`));
		expect(deletedUris).toEqual([]);
	});

	test("refuses an APK when the release has no digest, and deletes it", async () => {
		digestByUri.set(APK_URI, HEX);
		deletedUris.length = 0;
		await expect(verifyUpdateAsync(new File(APK_URI), releaseWithDigest(undefined))).rejects.toMatchObject({ failure: "verify" });
		expect(deletedUris).toEqual([APK_URI]);
	});

	test("refuses an APK when the release digest is not a SHA-256 digest", async () => {
		digestByUri.set(APK_URI, HEX);
		deletedUris.length = 0;
		await expect(verifyUpdateAsync(new File(APK_URI), releaseWithDigest(`md5:${HEX}`))).rejects.toMatchObject({ failure: "verify" });
		expect(deletedUris).toEqual([APK_URI]);
	});

	test("refuses an APK whose digest differs from the release digest, and deletes it", async () => {
		digestByUri.set(APK_URI, "f".repeat(64));
		deletedUris.length = 0;
		await expect(verifyUpdateAsync(new File(APK_URI), releaseWithDigest(`sha256:${HEX}`))).rejects.toMatchObject({ failure: "verify" });
		expect(deletedUris).toEqual([APK_URI]);
	});
});
