import type { EpisodeListQuery, SeasonListQuery } from "@reelvault/sdk/common";

import {
	type DetailsEpisodeFields,
	detailsEpisodeFields,
	type DetailsSeasonFields,
	detailsSeasonFields,
} from "@/common/api/queries/fields";

export const DETAILS_LIST_PAGE_LIMIT = 500;

export function detailsSeasonsListQuery(metadataId: string, cursor: string | undefined): SeasonListQuery<DetailsSeasonFields> {
	return {
		metadataId,
		fields: detailsSeasonFields,
		sortBy: "seasonNumber",
		sortOrder: "asc",
		limit: DETAILS_LIST_PAGE_LIMIT,
		...(cursor !== undefined ? { cursor } : {}),
	};
}

export function detailsSeasonEpisodesQuery(seasonId: string, cursor: string | undefined): EpisodeListQuery<DetailsEpisodeFields> {
	return {
		seasonId,
		fields: detailsEpisodeFields,
		include: ["mediaFiles"],
		sortBy: "episodeNumber",
		sortOrder: "asc",
		limit: DETAILS_LIST_PAGE_LIMIT,
		...(cursor !== undefined ? { cursor } : {}),
	};
}

export const DETAILS_QUERY_STALE_TIME = 300_000;
