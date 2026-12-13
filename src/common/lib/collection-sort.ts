import type { CollectionSortMode, MetadataSorting } from "@reelvault/sdk/common";

export interface CollectionSort {
	sortBy: NonNullable<MetadataSorting["sortBy"]>;
	sortOrder: NonNullable<MetadataSorting["sortOrder"]>;
}

const COLLECTION_SORTS: Partial<Record<CollectionSortMode, CollectionSort>> = {
	manual: { sortBy: "collectionOrder", sortOrder: "asc" },
	release_date: { sortBy: "releaseDate", sortOrder: "asc" },
	alphabetical: { sortBy: "sortTitle", sortOrder: "asc" },
	recently_added: { sortBy: "recentlyAdded", sortOrder: "desc" },
} satisfies Record<CollectionSortMode, CollectionSort>;

const FALLBACK_SORT: CollectionSort = { sortBy: "createdAt", sortOrder: "desc" };

export function collectionSort(sortMode: CollectionSortMode | undefined): CollectionSort {
	if (sortMode === undefined) return FALLBACK_SORT;
	// A mode this build does not know (an older server may send one) keeps the fallback.
	return COLLECTION_SORTS[sortMode] ?? FALLBACK_SORT;
}
