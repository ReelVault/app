import type {
	CollectionWithRelations,
	Company,
	EpisodeWithRelations,
	LibraryWithRelations,
	MediaFileWithRelation,
	Metadata,
	MetadataByIdResponse,
	MetadataNewContentFields,
	MetadataWithRelation,
	PersonByIdResponse,
	Profile,
	Season,
	UserRating,
	WatchedHistoryWithRelations,
} from "@reelvault/sdk/common";
import { defineFields, type SelectFields } from "@reelvault/sdk/common/fields";

export const metadataCardFields = defineFields<MetadataWithRelation & MetadataNewContentFields>()(
	"id",
	"type",
	"title",
	"releaseDate",
	"rating.avgScore",
	"images.imageType",
	"images.data.id",
	"images.data.updatedAt",
	"newContent",
);

/**
 * Card fields plus the overview, for the shelves the TV hero draws slides from (recommendations,
 * trending). The other rails never read `overview` — no card renders it and focus prefetches the
 * full details — so they ask for `metadataCardFields` alone.
 */
export const homeShelfFields = `${metadataCardFields},overview`;

/**
 * The card rows are core plus opt-in fragments, so every card list that draws its poster asks
 * for the image fragment alongside its field projection. Typed as the literal so it fits each
 * endpoint's narrower include union.
 */
export const cardImagesInclude: Array<"images"> = ["images"];

// The by-id core row plus the subpaths of the groups Q1 includes; the server
// only returns a group when its `include` name is sent, so fields alone never fetch them.
export const metadataDetailsFields = defineFields<MetadataByIdResponse>()(
	"id",
	"title",
	"type",
	"overview",
	"releaseDate",
	"state.inDefaultList",
	"state.status",
	"genres.id",
	"genres.name",
	"collection.id",
	"collection.name",
	"images.imageType",
	"images.data.id",
	"images.data.updatedAt",
);

export type MetadataDetailsFields = typeof metadataDetailsFields;

/** The episode tree, grouped client-side: season identity plus the rows the episode lists draw. */
export const detailsSeasonFields = defineFields<Season>()("id", "seasonNumber");

export type DetailsSeasonFields = typeof detailsSeasonFields;

export const detailsEpisodeFields = defineFields<EpisodeWithRelations>()(
	"id",
	"seasonId",
	"episodeNumber",
	"title",
	"overview",
	"imageId",
	"episodeType",
	"absoluteNumber",
	"mediaFiles.id",
	"mediaFiles.isDefault",
	"mediaFiles.duration",
	"preferredMediaFileId",
);

export type DetailsEpisodeFields = typeof detailsEpisodeFields;

/** Top-level movie files: only identity, default flag and duration feed the hero and the watched toggle. */
export const detailsMediaFileFields = defineFields<MediaFileWithRelation>()("id", "isDefault", "duration");

export type DetailsMediaFileFields = typeof detailsMediaFileFields;

/** The cast list of a title, requested on its own so the details screen does not wait for it. */
export const castFields = defineFields<MetadataByIdResponse>()("cast.character", "cast.data.id", "cast.data.name", "cast.data.imageId");

/** The person header's own row: avatar, birthday, credits and biography, shared by both surfaces. */
export const personFields = defineFields<PersonByIdResponse>()("imageId", "name", "birthday", "knownCredits", "biography");

export type PersonProfile = SelectFields<PersonByIdResponse, typeof personFields>;

export type CastFields = typeof castFields;

export const libraryFields: string = defineFields<LibraryWithRelations>()("id", "name", "type", "imageId");

export const watchedHistoryFields = defineFields<WatchedHistoryWithRelations>()(
	"id",
	"watchedAt",
	"metadata.id",
	"metadata.title",
	"episode.imageId",
	"episode.episodeNumber",
	"episode.title",
	"backdrop.id",
	"backdrop.updatedAt",
);

/** Company rows for the browse list: identity, name and poster only. */
export const companyListFields = defineFields<Company>()("id", "name", "imageId");

/** The current profile's rating bucket for one title (details progress read). */
export const userRatingFields = defineFields<UserRating>()("id", "rating");

/** Whether a profile requires its PIN, asked before routing the selection. */
export const profileHasPinFields = defineFields<Profile>()("hasPin");

/** Identity only: the core row every metadata list state read projects to (card states ride along via `include`). */
export const metadataListIdFields = defineFields<Metadata>()("id");

/** Identity only: the core row the play-`actions` read projects to. */
export const metadataActionsFields = defineFields<MetadataByIdResponse>()("id");

/** Identity plus owning title, to resolve a random episode pick to its series. */
export const randomPickMediaFileFields = defineFields<MediaFileWithRelation>()("id", "metadataId");

export const collectionListFields: string = defineFields<CollectionWithRelations>()(
	"id",
	"name",
	"sortMode",
	"metadataCount",
	"posterImages.imageId",
	"posterImages.updatedAt",
);
