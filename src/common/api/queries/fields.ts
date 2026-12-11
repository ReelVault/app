import type { CollectionWithRelations, FieldPath, LibraryWithRelations, MetadataWithRelation, Watchlist } from "@reelvault/sdk/common";

// Local copy of the SDK `defineFields` helper — importing it from the common
// barrel would pull elysia/typebox into the client bundle at runtime.
function defineFields<T>() {
	return (...paths: ReadonlyArray<FieldPath<T>>): string => paths.join(",");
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

export const watchlistFields = defineFields<Watchlist>()("id", "metadataId", "createdAt");

export const libraryFields = defineFields<LibraryWithRelations>()("id", "name", "type", "imageId");

export const collectionListFields = defineFields<CollectionWithRelations>()(
	"id",
	"name",
	"sortMode",
	"metadataCount",
	"posterImages.imageId",
	"posterImages.updatedAt",
);
