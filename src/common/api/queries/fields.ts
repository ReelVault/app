import type {
	CollectionWithRelations,
	DiscoverListInclude,
	EpisodeWithRelations,
	FieldPath,
	LibraryWithRelations,
	MediaFileWithRelation,
	MetadataByIdResponse,
	MetadataListInclude,
	MetadataWithRelation,
	Season,
	WatchedHistoryWithRelations,
	Watchlist,
} from "@reelvault/sdk/common";

// Local copy of the SDK `defineFields` helper — importing it from the common
// barrel would pull elysia/typebox into the client bundle at runtime.
type JoinPaths<Paths extends readonly string[], Result extends string = ""> = Paths extends readonly [
	infer Head extends string,
	...infer Tail extends string[],
]
	? JoinPaths<Tail, Result extends "" ? Head : `${Result},${Head}`>
	: Result;

// `join` produces a plain string at runtime; the comma-joined literal union is
// re-claimed at this single boundary so `SelectFields` receives the exact paths type.
function assertJoinedPaths<Paths extends readonly string[]>(_value: string, _witness?: Partial<Paths>): asserts _value is JoinPaths<Paths> {
	// Runtime strings are not verifiable against the literal union.
}

function defineFields<T>() {
	return <const Paths extends ReadonlyArray<FieldPath<T>>>(...paths: Paths): JoinPaths<Paths> => {
		const joined = paths.join(",");
		assertJoinedPaths<Paths>(joined);
		return joined;
	};
}

export const metadataCardFields = `${defineFields<MetadataWithRelation>()(
	"id",
	"type",
	"title",
	"releaseDate",
	"rating.avgScore",
	"images.imageType",
	"images.data.id",
	"images.data.updatedAt",
)},newContent`;

/** A home shelf card plus the overview the TV hero shows for the focused title. */
export const homeShelfFields = `${metadataCardFields},overview`;

/**
 * The metadata list rows are the title core plus opt-in fragments, so every card list
 * that draws its poster asks for the image fragment alongside its field projection.
 */
export const metadataCardInclude: MetadataListInclude[] = ["images"];

/** The discover lists accept the same image fragment (their include set without `actions`). */
export const discoverCardInclude: DiscoverListInclude[] = ["images"];

// The by-id core row plus the subpaths of the groups Q1 includes; the server
// only returns a group when its `include` name is sent, so fields alone never fetch them.
export const metadataDetailsFields = defineFields<MetadataByIdResponse>()(
	"id",
	"title",
	"type",
	"overview",
	"releaseDate",
	"state.inWatchlist",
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

/** The `seasons` page fragment of Q4: core identity plus the fragment rows the episode tree groups by. */
export const detailsSeasonsFragmentFields = defineFields<MetadataByIdResponse>()(
	"id",
	"type",
	"seasons.data.id",
	"seasons.data.seasonNumber",
	"seasons.hasMore",
);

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
);

export type DetailsEpisodeFields = typeof detailsEpisodeFields;

/** Top-level movie files: only identity, default flag and duration feed the hero and the watched toggle. */
export const detailsMediaFileFields = defineFields<MediaFileWithRelation>()("id", "isDefault", "duration");

export type DetailsMediaFileFields = typeof detailsMediaFileFields;

/** The cast list of a title, requested on its own so the details screen does not wait for it. */
export const castFields = defineFields<MetadataByIdResponse>()("cast.character", "cast.data.id", "cast.data.name", "cast.data.imageId");

export type CastFields = typeof castFields;

export const watchlistFields: string = defineFields<Watchlist>()("id", "metadataId", "createdAt");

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

export const collectionListFields: string = defineFields<CollectionWithRelations>()(
	"id",
	"name",
	"sortMode",
	"metadataCount",
	"posterImages.imageId",
	"posterImages.updatedAt",
);
