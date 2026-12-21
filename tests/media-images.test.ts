import { describe, expect, mock, test } from "bun:test";

import type { MediaCardLike, MediaImageRef } from "@/common/lib/media-images";

await mock.module("expo-constants", () => ({
	default: { expoConfig: null },
	expoConfig: null,
}));

const { imageUrl: sdkImageUrl } = await import("@reelvault/sdk/client");

const { resolveAssetUrl } = await import("@/common/lib/asset-url");
const { isTvBuild } = await import("@/common/lib/build-variant");
const { pickImageUrl, resolveImageUrl, toCardItem } = await import("@/common/lib/media-images");

// Reference copies of the implementations before the optimization, verbatim
// except for the `old` prefix, so parity is checked against the old behavior.
const OLD_PROTOCOL_REGEX = /^https?:\/\//i;
const OLD_TRAILING_SLASH_REGEX = /\/+$/;

function oldResolveAssetUrl(serverUrl: string | undefined, assetUrl: string | null | undefined): string | undefined {
	if (!assetUrl) return undefined;
	if (OLD_PROTOCOL_REGEX.test(assetUrl)) return assetUrl;
	if (!serverUrl) return undefined;
	const base = serverUrl.replace(OLD_TRAILING_SLASH_REGEX, "");
	return assetUrl.startsWith("/") ? `${base}${assetUrl}` : `${base}/${assetUrl}`;
}

function oldResolveImageUrl(
	serverUrl: string | undefined,
	imageId: string,
	options: { width?: number; height?: number; cacheKey?: string | number | boolean | Date } = {},
): string | undefined {
	const base = oldResolveAssetUrl(serverUrl, `/v1/images/${imageId}`);
	if (!base) return undefined;
	const params = new URLSearchParams();
	if (options.width) params.set("width", String(options.width));
	if (options.height) params.set("height", String(options.height));
	if (options.cacheKey !== undefined) params.set("v", String(options.cacheKey));
	const query = params.toString();
	return query.length > 0 ? `${base}?${query}` : base;
}

function oldPickImageUrl(
	serverUrl: string | undefined,
	images: readonly MediaImageRef[] | undefined,
	kinds: readonly string[],
	options: { width?: number; height?: number } = {},
): string | undefined {
	const kindsSet = new Set(kinds);
	const match = images?.find((image) => image.data !== null && kindsSet.has(image.imageType));
	if (!match?.data) return undefined;
	return oldResolveImageUrl(serverUrl, match.data.id, { ...options, cacheKey: match.data.updatedAt ?? undefined });
}

const SERVER_URLS: ReadonlyArray<string | undefined> = [
	undefined,
	"",
	"http://media.example:3030",
	"http://media.example:3030/",
	"http://media.example:3030///",
	"https://media.example.com",
	"https://media.example.com/",
	"/",
	"///",
	"http://server:3030/sub/path/",
];

const ASSET_PATHS: ReadonlyArray<string | null | undefined> = [
	undefined,
	null,
	"",
	"https://cdn.example.com/a.png",
	"http://cdn.example.com/a.png?x=1&y=2",
	"HTTPS://cdn.example.com/a.png",
	"/v1/images/abc",
	"v1/images/abc",
	"/poster.jpg?width=360&v=1",
	"poster.jpg?width=360",
	"//poster.jpg",
	"/path with spaces.jpg?a=b c",
];

const IMAGE_SETS: ReadonlyArray<readonly MediaImageRef[] | undefined> = [
	undefined,
	[],
	[{ imageType: "poster", data: { id: "poster-1", updatedAt: 1730000000000 } }],
	[
		{ imageType: "backdrop", data: { id: "backdrop-1", updatedAt: "2024-01-01T00:00:00.000Z" } },
		{ imageType: "poster", data: null },
		{ imageType: "primary", data: { id: "primary-1" } },
	],
	[{ imageType: "poster", data: { id: "poster-special", updatedAt: "a b+c&d=e?f/g" } }],
	[{ imageType: "primary", data: { id: "primary-2", updatedAt: true } }],
	[{ imageType: "backdrop", data: { id: "backdrop-2", updatedAt: false } }],
	[{ imageType: "poster", data: { id: "dated", updatedAt: new Date("2024-06-01T12:00:00.000Z") } }],
	[{ imageType: "logo", data: { id: "logo-1", updatedAt: "a b+c&d=e?f" } }],
	[{ imageType: "poster", data: { id: "null-key", updatedAt: null } }],
	[{ imageType: "poster", data: { id: "zero-key", updatedAt: 0 } }],
];

const KIND_SETS: ReadonlyArray<readonly string[]> = [["poster", "primary"], ["backdrop"], [], ["primary"]];

const PICK_OPTIONS: ReadonlyArray<{ width?: number; height?: number }> = [
	{},
	{ width: 360 },
	{ width: 720, height: 405 },
	{ width: 0, height: 0 },
];

describe("resolveAssetUrl byte parity", () => {
	test("matches the old implementation over the corpus", () => {
		let count = 0;
		for (const serverUrl of SERVER_URLS) {
			for (const assetPath of ASSET_PATHS) {
				expect(resolveAssetUrl(serverUrl, assetPath)).toBe(oldResolveAssetUrl(serverUrl, assetPath));
				count += 1;
			}
		}
		expect(count).toBe(SERVER_URLS.length * ASSET_PATHS.length);
	});

	test("alternating serverUrls still match the old implementation", () => {
		const alternating: ReadonlyArray<string | undefined> = [
			"http://a.example.com/",
			"http://b.example.com///",
			"http://a.example.com/",
			undefined,
			"http://b.example.com///",
			"",
			"http://a.example.com/",
		];
		for (const serverUrl of alternating) {
			expect(resolveAssetUrl(serverUrl, "/v1/images/x")).toBe(oldResolveAssetUrl(serverUrl, "/v1/images/x"));
			expect(resolveAssetUrl(serverUrl, "poster.jpg?width=360")).toBe(oldResolveAssetUrl(serverUrl, "poster.jpg?width=360"));
		}
	});
});

describe("resolveImageUrl path segment encoding", () => {
	const SERVER = "http://media.example:3030";

	test("leaves a normal image id unchanged", () => {
		expect(resolveImageUrl(SERVER, "abc-123", { width: 360 })).toBe("http://media.example:3030/v1/images/abc-123?width=360");
		expect(resolveImageUrl(SERVER, "a.b", {})).toBe("http://media.example:3030/v1/images/a.b");
	});

	test("encodes separators and query delimiters inside the id as one segment", () => {
		expect(resolveImageUrl(SERVER, "../escape", { width: 360 })).toBe("http://media.example:3030/v1/images/..%2Fescape?width=360");
		expect(resolveImageUrl(SERVER, "a/b", {})).toBe("http://media.example:3030/v1/images/a%2Fb");
		expect(resolveImageUrl(SERVER, "a b", {})).toBe("http://media.example:3030/v1/images/a%20b");
		expect(resolveImageUrl(SERVER, "a?x=1#frag", { width: 360 })).toBe("http://media.example:3030/v1/images/a%3Fx%3D1%23frag?width=360");
		expect(resolveImageUrl(SERVER, "a+b&c", { height: 450, cacheKey: "v 1" })).toBe(
			"http://media.example:3030/v1/images/a%2Bb%26c?height=450&v=v+1",
		);
	});

	test("matches the SDK imageUrl path for valid ids and refuses the ids it refuses", () => {
		for (const id of ["abc-123", "a/b", "a b", "a?x=1#frag", "a+b&c", "../escape"]) {
			expect(resolveImageUrl(SERVER, id, { width: 360 })).toBe(`${SERVER}${sdkImageUrl(id)}?width=360`);
		}
		for (const id of ["", ".", "..", "%2e", "%2e%2e", ".%2e", "\uD800"]) {
			expect(() => sdkImageUrl(id)).toThrow();
			expect(resolveImageUrl(SERVER, id, {})).toBeUndefined();
		}
	});

	test("refuses ids that cannot form one segment", () => {
		expect(resolveImageUrl(SERVER, "..", {})).toBeUndefined();
		expect(resolveImageUrl(SERVER, ".", {})).toBeUndefined();
		expect(resolveImageUrl(SERVER, "%2e%2e", {})).toBeUndefined();
		expect(resolveImageUrl(SERVER, "%2e", {})).toBeUndefined();
		expect(resolveImageUrl(SERVER, ".%2e", {})).toBeUndefined();
		expect(resolveImageUrl(SERVER, "", {})).toBeUndefined();
		expect(resolveImageUrl(SERVER, "\uD800", {})).toBeUndefined();
	});
});

describe("pickImageUrl byte parity", () => {
	test("matches the old implementation over the corpus", () => {
		let count = 0;
		for (const serverUrl of SERVER_URLS) {
			for (const images of IMAGE_SETS) {
				for (const kinds of KIND_SETS) {
					for (const options of PICK_OPTIONS) {
						expect(pickImageUrl(serverUrl, images, kinds, options)).toBe(oldPickImageUrl(serverUrl, images, kinds, options));
						count += 1;
					}
				}
			}
		}
		expect(count).toBe(SERVER_URLS.length * IMAGE_SETS.length * KIND_SETS.length * PICK_OPTIONS.length);
	});
});

describe("toCardItem poster/backdrop parity", () => {
	test("returns identical posterUrl/backdropUrl for a sample metadata object", () => {
		const serverUrl = "http://media.example:3030///";
		const metadata: MediaCardLike = {
			id: "m1",
			title: "Film",
			type: "movie",
			releaseDate: "2024-01-01",
			images: [
				{ imageType: "backdrop", data: { id: "bd1", updatedAt: 111 } },
				{ imageType: "poster", data: null },
				{ imageType: "poster", data: { id: "po1", updatedAt: "a b+c" } },
				{ imageType: "primary", data: { id: "pr1" } },
			],
			rating: { avgScore: 8.5 },
			newContent: "title",
		};
		const item = toCardItem(serverUrl, metadata);
		expect(item.posterUrl).toBe(oldPickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: isTvBuild ? 240 : 360 }));
		expect(item.backdropUrl).toBe(oldPickImageUrl(serverUrl, metadata.images, ["backdrop"], { width: isTvBuild ? 480 : 720 }));
	});

	test("keeps an explicit backdropUrl and handles an undefined server", () => {
		const metadata: MediaCardLike = {
			id: "m2",
			title: "Show",
			type: "tv_show",
			backdropUrl: "https://cdn.example.com/backdrop.jpg",
			images: [{ imageType: "poster", data: { id: "po2", updatedAt: 222 } }],
		};
		const item = toCardItem(undefined, metadata);
		expect(item.posterUrl).toBe(oldPickImageUrl(undefined, metadata.images, ["poster", "primary"], { width: isTvBuild ? 240 : 360 }));
		expect(item.backdropUrl).toBe(metadata.backdropUrl);
	});
});
