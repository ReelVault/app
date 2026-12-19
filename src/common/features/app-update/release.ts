import { isNewerVersion } from "./version";

const DEFAULT_REPOSITORY = "ReelVault/app";
const REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export interface UpdateEnvironment {
	readonly EXPO_PUBLIC_UPDATE_REPOSITORY?: string | undefined;
	readonly EXPO_PUBLIC_UPDATE_API_URL?: string | undefined;
}

export interface UpdateConfig {
	repository: string;
	latestReleaseApiUrl: string;
	latestReleasePageUrl: string;
}

function parseRepository(value: string | undefined): string {
	const trimmed = value?.trim();
	if (trimmed === undefined || trimmed.length === 0 || !REPOSITORY_PATTERN.test(trimmed)) return DEFAULT_REPOSITORY;
	const [owner, name] = trimmed.split("/");
	if (owner === "." || owner === ".." || name === "." || name === "..") return DEFAULT_REPOSITORY;
	return `${owner}/${name}`;
}

function parseApiUrl(value: string | undefined, repository: string): string {
	const fallback = `https://api.github.com/repos/${repository}/releases/latest`;
	const trimmed = value?.trim();
	if (trimmed === undefined || trimmed.length === 0) return fallback;
	try {
		const url = new URL(trimmed);
		if (url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.hostname.length === 0) return fallback;
		return url.href;
	} catch {
		return fallback;
	}
}

/**
 * Resolves the public update-check endpoints from the build's public update env
 * values. A malformed or insecure value is ignored in favour of the GitHub default,
 * so a bad build setting cannot point the app at a plain-HTTP or malformed endpoint.
 */
export function resolveUpdateConfig(env: UpdateEnvironment): UpdateConfig {
	const repository = parseRepository(env.EXPO_PUBLIC_UPDATE_REPOSITORY);
	return {
		repository,
		latestReleaseApiUrl: parseApiUrl(env.EXPO_PUBLIC_UPDATE_API_URL, repository),
		latestReleasePageUrl: `https://github.com/${repository}/releases/latest`,
	};
}

// Direct member reads are what Expo's Babel transform inlines in production; passing
// process.env itself would leave the values un-inlined in release bundles.
const UPDATE_CONFIG = resolveUpdateConfig({
	EXPO_PUBLIC_UPDATE_REPOSITORY: process.env.EXPO_PUBLIC_UPDATE_REPOSITORY,
	EXPO_PUBLIC_UPDATE_API_URL: process.env.EXPO_PUBLIC_UPDATE_API_URL,
});
const LATEST_RELEASE_API_URL = UPDATE_CONFIG.latestReleaseApiUrl;
const LATEST_RELEASE_PAGE_URL = UPDATE_CONFIG.latestReleasePageUrl;
const LATEST_RELEASE_FETCH_TIMEOUT_MS = 15_000;
const TV_ASSET_MARKER = /-tv-/i;
const LEADING_V = /^v/;
const MARKDOWN_HEADING = /^#{1,6}\s+/;
const MARKDOWN_BULLET = /^\s*[*-]\s+/;
const MARKDOWN_BOLD = /\*\*(.+?)\*\*/g;
const MARKDOWN_CODE = /`([^`]+)`/g;
const MARKDOWN_IMAGE = /!\[([^\]]*)\]\([^)]*\)/g;
const MARKDOWN_LINK = /\[([^\]]+)\]\([^)]*\)/g;
const MARKDOWN_REFERENCE_LINK = /\[([^\]]+)\]\[[^\]]*\]/g;
const FULL_CHANGELOG_LINE = /^\s*full changelog:/i;

interface GithubReleaseAsset {
	name: string;
	browser_download_url: string;
	size?: number;
	digest?: string | null;
}

export interface GithubRelease {
	tag_name: string;
	html_url: string;
	body: string | null;
	published_at: string | null;
	draft: boolean;
	prerelease: boolean;
	assets: GithubReleaseAsset[];
}

export type AppPlatform = "android" | "android-tv";

const PLATFORM_ASSET_MATCHERS: Record<AppPlatform, (assetName: string) => boolean> = {
	android: (assetName) => assetName.toLowerCase().endsWith(".apk") && !TV_ASSET_MARKER.test(assetName),
	"android-tv": (assetName) => assetName.toLowerCase().endsWith(".apk") && TV_ASSET_MARKER.test(assetName),
};

export interface AppRelease {
	version: string;
	releaseUrl: string;
	apkUrl: string | undefined;
	apkName: string | undefined;
	apkSize: number | undefined;
	apkDigest: string | undefined;
	notes: string;
	publishedAt: string | undefined;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function isGithubReleaseAsset(value: unknown): value is GithubReleaseAsset {
	return (
		typeof value === "object" &&
		value !== null &&
		"name" in value &&
		typeof value.name === "string" &&
		"browser_download_url" in value &&
		typeof value.browser_download_url === "string" &&
		(!("size" in value) || typeof value.size === "number") &&
		(!("digest" in value) || typeof value.digest === "string" || value.digest === null)
	);
}

function isGithubRelease(value: unknown): value is GithubRelease {
	return (
		typeof value === "object" &&
		value !== null &&
		"tag_name" in value &&
		typeof value.tag_name === "string" &&
		"html_url" in value &&
		typeof value.html_url === "string" &&
		"body" in value &&
		(typeof value.body === "string" || value.body === null) &&
		"published_at" in value &&
		(typeof value.published_at === "string" || value.published_at === null) &&
		"draft" in value &&
		typeof value.draft === "boolean" &&
		"prerelease" in value &&
		typeof value.prerelease === "boolean" &&
		"assets" in value &&
		Array.isArray(value.assets) &&
		value.assets.every(isGithubReleaseAsset)
	);
}

export async function fetchLatestRelease(fetchImpl: FetchLike = fetch): Promise<GithubRelease> {
	const response = await fetchImpl(LATEST_RELEASE_API_URL, {
		headers: {
			Accept: "application/vnd.github+json",
			"User-Agent": "ReelVault-App",
			"X-GitHub-Api-Version": "2022-11-28",
		},
		signal: AbortSignal.timeout(LATEST_RELEASE_FETCH_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`Latest release lookup failed with HTTP ${response.status}`);
	const body: unknown = await response.json();
	if (!isGithubRelease(body)) throw new Error("Latest release payload has an unexpected shape");
	return body;
}

export function toAppRelease(release: GithubRelease, platform: AppPlatform = "android"): AppRelease | null {
	if (release.draft || release.prerelease) return null;
	const apk = release.assets.find((asset) => PLATFORM_ASSET_MATCHERS[platform](asset.name));
	return {
		version: release.tag_name.replace(LEADING_V, ""),
		releaseUrl: release.html_url || LATEST_RELEASE_PAGE_URL,
		apkUrl: apk?.browser_download_url,
		apkName: apk?.name,
		apkSize: apk?.size,
		apkDigest: apk?.digest ?? undefined,
		notes: formatChangelog(release.body ?? ""),
		publishedAt: release.published_at ?? undefined,
	};
}

export function isUpdateAvailable(release: AppRelease, installedVersion: string): boolean {
	return release.apkUrl !== undefined && isNewerVersion(release.version, installedVersion);
}

export function formatChangelog(markdown: string): string {
	return markdown
		.split("\n")
		.map((line) => line.trimEnd())
		.map((line) => line.replace(MARKDOWN_HEADING, "").replace(MARKDOWN_BULLET, "• "))
		.map((line) =>
			line
				.replace(MARKDOWN_IMAGE, "$1")
				.replace(MARKDOWN_LINK, "$1")
				.replace(MARKDOWN_REFERENCE_LINK, "$1")
				.replace(MARKDOWN_BOLD, "$1")
				.replace(MARKDOWN_CODE, "$1"),
		)
		.filter((line) => !FULL_CHANGELOG_LINE.test(line))
		.join("\n")
		.trim();
}
