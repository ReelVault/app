import { imageUrl, ReelVaultValidationError } from "@reelvault/sdk/client";

import { resolveAssetUrl } from "./asset-url";
import { isTvBuild } from "./build-variant";

export interface MediaImageRef {
	imageType: string;
	data: { id: string; updatedAt?: string | number | boolean | Date | null } | null;
}

const POSTER_KINDS = ["poster", "primary"] as const;
const BACKDROP_KINDS = ["backdrop"] as const;

export function resolveImageUrl(
	serverUrl: string | undefined,
	imageId: string,
	options: { width?: number; height?: number; cacheKey?: string | number | boolean | Date } = {},
): string | undefined {
	let path: string;
	try {
		path = imageUrl(imageId);
	} catch (error) {
		if (error instanceof ReelVaultValidationError) return undefined;
		throw error;
	}
	const base = resolveAssetUrl(serverUrl, path);
	if (!base) return undefined;
	const params = new URLSearchParams();
	if (options.width) params.set("width", String(options.width));
	if (options.height) params.set("height", String(options.height));
	if (options.cacheKey !== undefined) params.set("v", String(options.cacheKey));
	const query = params.toString();
	return query.length > 0 ? `${base}?${query}` : base;
}

export function pickImageUrl(
	serverUrl: string | undefined,
	images: readonly MediaImageRef[] | undefined,
	kinds: readonly string[],
	options: { width?: number; height?: number } = {},
): string | undefined {
	const match = images?.find((image) => {
		if (image.data === null) return false;
		for (const kind of kinds) {
			if (kind === image.imageType) return true;
		}
		return false;
	});
	if (!match?.data) return undefined;
	return resolveImageUrl(serverUrl, match.data.id, { ...options, cacheKey: match.data.updatedAt ?? undefined });
}

export interface MediaCardItem {
	id: string;
	title: string;
	type: "movie" | "tv_show";
	releaseDate?: string | null;
	posterUrl?: string;
	backdropUrl?: string;
	rating?: number;
	newContent?: "title" | "episodes" | null;
}

export interface MediaCardLike {
	id: string;
	title: string;
	type: "movie" | "tv_show";
	releaseDate?: string | null;
	images?: readonly MediaImageRef[];
	backdropUrl?: string;
	rating?: { avgScore?: number | null } | null;
	newContent?: "title" | "episodes" | null;
}

// Query data is replaced immutably on refetch, so a metadata object's identity implies
// its contents; WeakMap entries die with the metadata object. The widths derive from
// isTvBuild, a build-time constant, so serverUrl is the only varying input.
const cardItemCache = new WeakMap<MediaCardLike, Map<string | undefined, MediaCardItem>>();

export function toCardItem(serverUrl: string | undefined, metadata: MediaCardLike): MediaCardItem {
	const score = metadata.rating?.avgScore;
	// TV fleet is 1080p at density 320 (2x), so its cards need fewer px; phone (~3x) is unchanged.
	const posterWidth = isTvBuild ? 240 : 360;
	const backdropWidth = isTvBuild ? 480 : 720;
	const byServerUrl = cardItemCache.get(metadata);
	const cached = byServerUrl?.get(serverUrl);
	if (cached) return cached;
	const item: MediaCardItem = {
		id: metadata.id,
		title: metadata.title,
		type: metadata.type,
		releaseDate: metadata.releaseDate ?? undefined,
		posterUrl: pickImageUrl(serverUrl, metadata.images, POSTER_KINDS, { width: posterWidth }),
		backdropUrl: metadata.backdropUrl ?? pickImageUrl(serverUrl, metadata.images, BACKDROP_KINDS, { width: backdropWidth }),
		rating: score !== undefined && score !== null && score > 0 ? score : undefined,
		newContent: metadata.newContent ?? null,
	};
	if (byServerUrl) byServerUrl.set(serverUrl, item);
	else cardItemCache.set(metadata, new Map([[serverUrl, item]]));
	return item;
}
