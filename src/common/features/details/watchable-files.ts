import type { ReelVaultClient } from "@reelvault/sdk/client";
import type { EpisodeListQuery, EpisodeWithRelations } from "@reelvault/sdk/common";
import { defineFields } from "@reelvault/sdk/common/fields";
import { fetchCursorPages } from "@/common/features/browse/cursor-pages";

const WATCHABLE_EPISODE_PAGE_LIMIT = 500;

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
