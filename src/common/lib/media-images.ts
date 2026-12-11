import { resolveAssetUrl } from "./asset-url";

export interface MediaImageRef {
	imageType: string;
	data: { id: string; updatedAt?: string | number | boolean | Date | null } | null;
}

export function resolveImageUrl(
	serverUrl: string | undefined,
	imageId: string,
	options: { width?: number; height?: number; cacheKey?: string | number | boolean | Date } = {},
): string | undefined {
	const base = resolveAssetUrl(serverUrl, `/v1/images/${imageId}`);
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
	const kindsSet = new Set(kinds);
	const match = images?.find((image) => image.data !== null && kindsSet.has(image.imageType));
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

export function toCardItem(serverUrl: string | undefined, metadata: MediaCardLike): MediaCardItem {
	const score = metadata.rating?.avgScore;
	return {
		id: metadata.id,
		title: metadata.title,
		type: metadata.type,
		releaseDate: metadata.releaseDate ?? undefined,
		posterUrl: pickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: 360 }),
		backdropUrl: metadata.backdropUrl ?? pickImageUrl(serverUrl, metadata.images, ["backdrop"], { width: 720 }),
		rating: score !== undefined && score !== null && score > 0 ? score : undefined,
		newContent: metadata.newContent ?? null,
	};
}
