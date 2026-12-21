import { describe, expect, test } from "bun:test";

import {
	fetchLatestRelease,
	formatChangelog,
	type GithubRelease,
	isUpdateAvailable,
	toAppRelease,
} from "@/common/features/app-update/release";
import { isNewerVersion } from "@/common/features/app-update/version";

function release(overrides: Partial<GithubRelease> = {}): GithubRelease {
	return {
		tag_name: "v0.2.0",
		html_url: "https://github.com/ReelVault/app/releases/tag/v0.2.0",
		body: "## What's Changed\n* Fixed playback by @someone in https://github.com/ReelVault/app/pull/1",
		published_at: "2026-12-03T10:00:00Z",
		draft: false,
		prerelease: false,
		assets: [
			{ name: "source.zip", browser_download_url: "https://example.test/source.zip" },
			{ name: "ReelVault-0.2.0.apk", browser_download_url: "https://example.test/ReelVault-0.2.0.apk" },
		],
		...overrides,
	};
}

function appRelease(overrides: Partial<GithubRelease> = {}) {
	const mapped = toAppRelease(release(overrides));
	if (mapped === null) throw new Error("expected a release");
	return mapped;
}

describe("isNewerVersion", () => {
	test("detects newer major, minor and patch versions", () => {
		expect(isNewerVersion("1.0.0", "0.9.9")).toBe(true);
		expect(isNewerVersion("0.3.0", "0.2.9")).toBe(true);
		expect(isNewerVersion("0.2.1", "0.2.0")).toBe(true);
	});

	test("ignores equal and older versions", () => {
		expect(isNewerVersion("0.2.0", "0.2.0")).toBe(false);
		expect(isNewerVersion("0.1.9", "0.2.0")).toBe(false);
	});

	test("accepts a leading v and compares numerically, not as text", () => {
		expect(isNewerVersion("v0.10.0", "0.9.0")).toBe(true);
		expect(isNewerVersion("v0.2.0", "0.2.0")).toBe(false);
	});

	test("never reports an update for unparseable versions", () => {
		expect(isNewerVersion("latest", "0.1.0")).toBe(false);
		expect(isNewerVersion("1.0.0", "unknown")).toBe(false);
		expect(isNewerVersion("1.0", "0.1.0")).toBe(false);
	});
});

describe("toAppRelease", () => {
	test("maps the release with its APK, page, changelog and date", () => {
		expect(appRelease()).toEqual({
			version: "0.2.0",
			releaseUrl: "https://github.com/ReelVault/app/releases/tag/v0.2.0",
			apkUrl: "https://example.test/ReelVault-0.2.0.apk",
			apkName: "ReelVault-0.2.0.apk",
			apkSize: undefined,
			apkDigest: undefined,
			notes: "What's Changed\n• Fixed playback by @someone in https://github.com/ReelVault/app/pull/1",
			publishedAt: "2026-12-03T10:00:00Z",
		});
	});

	test("keeps the APK name, size and checksum for the downloader", () => {
		const mapped = toAppRelease(
			release({
				assets: [
					{
						name: "ReelVault-0.2.0.apk",
						browser_download_url: "https://example.test/ReelVault-0.2.0.apk",
						size: 41_473_116,
						digest: "sha256:57b2492e7f6ee2c816ac806aeb3f820cc686d649a6af02f96af86555b534e1c7",
					},
				],
			}),
		);
		expect(mapped?.apkName).toBe("ReelVault-0.2.0.apk");
		expect(mapped?.apkSize).toBe(41_473_116);
		expect(mapped?.apkDigest).toBe("sha256:57b2492e7f6ee2c816ac806aeb3f820cc686d649a6af02f96af86555b534e1c7");
	});

	test("returns null for drafts and prereleases", () => {
		expect(toAppRelease(release({ draft: true }))).toBeNull();
		expect(toAppRelease(release({ prerelease: true }))).toBeNull();
	});

	test("keeps the release without an APK, so the page can still show its changelog", () => {
		expect(appRelease({ assets: [] }).apkUrl).toBeUndefined();
	});

	test("handles a release with no description", () => {
		expect(appRelease({ body: null, published_at: null }).notes).toBe("");
		expect(appRelease({ body: null, published_at: null }).publishedAt).toBeUndefined();
	});
});

describe("platform assets", () => {
	const both = [
		{ name: "ReelVault-TV-0.2.0.apk", browser_download_url: "https://example.test/ReelVault-TV-0.2.0.apk" },
		{ name: "ReelVault-0.2.0.apk", browser_download_url: "https://example.test/ReelVault-0.2.0.apk" },
	];

	test("a phone install never picks the TV APK, whatever the asset order", () => {
		expect(toAppRelease(release({ assets: both }), "android")?.apkUrl).toBe("https://example.test/ReelVault-0.2.0.apk");
	});

	test("a TV install picks the TV APK", () => {
		expect(toAppRelease(release({ assets: both }), "android-tv")?.apkUrl).toBe("https://example.test/ReelVault-TV-0.2.0.apk");
	});

	test("a release published before TV builds exist offers nothing to a TV install", () => {
		const legacy = [{ name: "ReelVault-0.1.0.apk", browser_download_url: "https://example.test/ReelVault-0.1.0.apk" }];
		const mapped = toAppRelease(release({ tag_name: "v0.1.0", assets: legacy }), "android-tv");
		expect(mapped?.apkUrl).toBeUndefined();
		expect(mapped === null ? false : isUpdateAvailable(mapped, "0.0.1")).toBe(false);
	});

	test("a legacy single-APK release still updates a phone install", () => {
		const legacy = [{ name: "ReelVault-0.1.0.apk", browser_download_url: "https://example.test/ReelVault-0.1.0.apk" }];
		expect(toAppRelease(release({ assets: legacy }))?.apkUrl).toBe("https://example.test/ReelVault-0.1.0.apk");
	});
});

describe("isUpdateAvailable", () => {
	test("is true for a newer release with an APK", () => {
		expect(isUpdateAvailable(appRelease(), "0.1.0")).toBe(true);
	});

	test("is false when the installed version is current", () => {
		expect(isUpdateAvailable(appRelease(), "0.2.0")).toBe(false);
	});

	test("is false while the release has no APK attached yet", () => {
		expect(isUpdateAvailable(appRelease({ assets: [] }), "0.1.0")).toBe(false);
	});
});

describe("formatChangelog", () => {
	test("turns markdown headings, bullets, bold and code into plain text", () => {
		expect(formatChangelog("# Title\n* **Bold** and `code`\n- item")).toBe("Title\n• Bold and code\n• item");
		expect(formatChangelog("Fixes\n- item\n\nFull Changelog: https://github.com/ReelVault/app/compare/v0.3.0...v0.4.0")).toBe(
			"Fixes\n• item",
		);
		expect(formatChangelog("**Full Changelog**: https://github.com/ReelVault/app/compare/v0.3.0...v0.4.0\n- item")).toBe("• item");
	});

	test("turns markdown links and images into their label text", () => {
		expect(formatChangelog("See [the guide](https://example.test/guide) now")).toBe("See the guide now");
		expect(formatChangelog("- **[Bold link](https://example.test/guide)**")).toBe("• Bold link");
		expect(formatChangelog("![Settings screen](https://example.test/shots/settings.png)")).toBe("Settings screen");
		expect(formatChangelog("Read [the guide][docs] first")).toBe("Read the guide first");
	});

	test("trims surrounding whitespace", () => {
		expect(formatChangelog("\n\nhello\n\n")).toBe("hello");
	});
});

describe("fetchLatestRelease", () => {
	test("reads the latest release from the GitHub API", async () => {
		const requested: string[] = [];
		let signal: AbortSignal | undefined;
		const fakeFetch = (url: string, init?: RequestInit): Promise<Response> => {
			requested.push(url);
			signal = init?.signal ?? undefined;
			return Promise.resolve(new Response(JSON.stringify(release()), { status: 200 }));
		};
		const result = await fetchLatestRelease(fakeFetch);
		expect(requested).toEqual(["https://api.github.com/repos/ReelVault/app/releases/latest"]);
		expect(signal).toBeInstanceOf(AbortSignal);
		expect(signal?.aborted).toBe(false);
		expect(result.tag_name).toBe("v0.2.0");
	});

	test("propagates a network failure so the caller can stay silent", async () => {
		const fakeFetch = (): Promise<Response> => Promise.reject(new TypeError("Network request failed"));
		await expect(fetchLatestRelease(fakeFetch)).rejects.toThrow("Network request failed");
	});

	test("throws on a failed lookup so the caller can stay silent", async () => {
		const fakeFetch = (): Promise<Response> => Promise.resolve(new Response("rate limited", { status: 403 }));
		await expect(fetchLatestRelease(fakeFetch)).rejects.toThrow("HTTP 403");
	});

	test("rejects a payload that does not look like a release", async () => {
		const fakeFetch = (): Promise<Response> => Promise.resolve(new Response(JSON.stringify({ message: "Not Found" }), { status: 200 }));
		await expect(fetchLatestRelease(fakeFetch)).rejects.toThrow("unexpected shape");
	});
});
