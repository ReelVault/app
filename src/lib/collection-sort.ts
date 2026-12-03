import type { MetadataSorting } from "@reelvault/sdk/common";

export interface CollectionSort {
	sortBy: NonNullable<MetadataSorting["sortBy"]>;
	sortOrder: NonNullable<MetadataSorting["sortOrder"]>;
}

export function collectionSort(sortMode: string | undefined): CollectionSort {
	switch (sortMode ?? "") {
		case "manual":
			return { sortBy: "collectionOrder", sortOrder: "asc" };
		case "release_date":
			return { sortBy: "releaseDate", sortOrder: "asc" };
		case "alphabetical":
			return { sortBy: "sortTitle", sortOrder: "asc" };
		case "recently_added":
			return { sortBy: "recentlyAdded", sortOrder: "desc" };
		default:
			return { sortBy: "createdAt", sortOrder: "desc" };
	}
}
