import { COLLECTION_ITEMS_SORT, type CollectionSortMode, type MetadataSorting } from "@reelvault/sdk/common";

export interface CollectionSort {
	sortBy: NonNullable<MetadataSorting["sortBy"]>;
	sortOrder: NonNullable<MetadataSorting["sortOrder"]>;
}

const FALLBACK_SORT: CollectionSort = { sortBy: "createdAt", sortOrder: "desc" };

export function collectionSort(sortMode: CollectionSortMode | undefined): CollectionSort {
	if (sortMode === undefined) return FALLBACK_SORT;
	// A mode this build does not know (an older server may send one) keeps the fallback.
	return Object.hasOwn(COLLECTION_ITEMS_SORT, sortMode) ? COLLECTION_ITEMS_SORT[sortMode] : FALLBACK_SORT;
}
