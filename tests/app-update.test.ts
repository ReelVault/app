import { describe, expect, test } from "bun:test";
import { fetchLatestRelease, formatChangelog, type GithubRelease, isUpdateAvailable, toAppRelease } from "@/features/app-update/release";
import { isNewerVersion } from "@/features/app-update/version";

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
			notes: "What's Changed\n• Fixed playback by @someone in https://github.com/ReelVault/app/pull/1",
			publishedAt: "2026-12-03T10:00:00Z",
		});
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
	});

	test("trims surrounding whitespace", () => {
		expect(formatChangelog("\n\nhello\n\n")).toBe("hello");
	});
});

describe("fetchLatestRelease", () => {
	test("reads the latest release from the GitHub API", async () => {
		const requested: string[] = [];
		const fakeFetch = (url: string): Promise<Response> => {
			requested.push(url);
			return Promise.resolve(new Response(JSON.stringify(release()), { status: 200 }));
		};
		const result = await fetchLatestRelease(fakeFetch);
		expect(requested).toEqual(["https://api.github.com/repos/ReelVault/app/releases/latest"]);
		expect(result.tag_name).toBe("v0.2.0");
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
