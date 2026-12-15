import type { ReelVaultClient } from "@reelvault/sdk/client";
import { type EpisodeListQuery, type EpisodeWithRelations, WATCHED_HISTORY_MAX_BULK_IDS } from "@reelvault/sdk/common";
import { defineFields } from "@reelvault/sdk/common/fields";
import { fetchCursorPages } from "@/common/features/browse/cursor-pages";

const WATCHABLE_EPISODE_PAGE_LIMIT = 500;

/** The SDK contract's per-request watched-history id cap. */
export const WATCHED_HISTORY_BULK_MAX_IDS = WATCHED_HISTORY_MAX_BULK_IDS;

export const watchableEpisodeFields = defineFields<EpisodeWithRelations>()("id", "mediaFiles.id");

export function watchableEpisodesQuery(metadataId: string, cursor: string | undefined): EpisodeListQuery<typeof watchableEpisodeFields> {
	return {
		metadataId,
		fields: watchableEpisodeFields,
		include: ["mediaFiles"],
		sortBy: "episodeNumber",
		sortOrder: "asc",
		limit: WATCHABLE_EPISODE_PAGE_LIMIT,
		...(cursor !== undefined ? { cursor } : {}),
	};
}

type EpisodesReader = Pick<ReelVaultClient, "episodes">;

/** Every watchable media file id of a series, honoring the profile's specials policy without loading the episode display rows. */
export async function fetchWatchableFileIds(metadataId: string, client: EpisodesReader): Promise<string[]> {
	const episodes = await fetchCursorPages((cursor) => client.episodes.list(watchableEpisodesQuery(metadataId, cursor)));
	return episodes.flatMap((episode) => episode.mediaFiles.map((file) => file.id));
}

/** Splits watched-history ids into contract-sized requests, preserving their order. */
export function chunkWatchableFileIds(ids: readonly string[]): string[][] {
	const chunks: string[][] = [];
	for (let start = 0; start < ids.length; start += WATCHED_HISTORY_BULK_MAX_IDS) {
		chunks.push(ids.slice(start, start + WATCHED_HISTORY_BULK_MAX_IDS));
	}
	return chunks;
}
