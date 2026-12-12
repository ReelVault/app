import type { CollectionWithRelations, FieldPath, LibraryWithRelations, MetadataWithRelation, Watchlist } from "@reelvault/sdk/common";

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

export const metadataDetailsFields = defineFields<MetadataWithRelation>()(
	"id",
	"title",
	"type",
	"overview",
	"releaseDate",
	"rating.avgScore",
	"genres.id",
	"genres.name",
	"collections.id",
	"collections.name",
	"images.imageType",
	"images.data.id",
	"images.data.updatedAt",
);

export type MetadataDetailsFields = typeof metadataDetailsFields;

/** The episode tree request only needs the seasons; the title itself comes from the core request. */
export const seasonsViewFields = defineFields<MetadataWithRelation>()("id");

export type SeasonsViewFields = typeof seasonsViewFields;

/** The cast list of a title, requested on its own so the details screen does not wait for it. */
export const castFields = defineFields<MetadataWithRelation>()("cast.character", "cast.data.id", "cast.data.name", "cast.data.imageId");

export type CastFields = typeof castFields;

export const watchlistFields: string = defineFields<Watchlist>()("id", "metadataId", "createdAt");

export const libraryFields: string = defineFields<LibraryWithRelations>()("id", "name", "type", "imageId");

export const collectionListFields: string = defineFields<CollectionWithRelations>()(
	"id",
	"name",
	"sortMode",
	"metadataCount",
	"posterImages.imageId",
	"posterImages.updatedAt",
);
