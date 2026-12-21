import type { LibraryType } from "@reelvault/sdk/common";

import { t } from "@/common/i18n/messages";

import type { MediaCardItem } from "./media-images";

export function libraryTypeLabel(type: LibraryType): string {
	if (type === "movies") return t().libraryTypeMovies();
	if (type === "local_videos") return t().libraryTypeLocalVideos();
	return t().libraryTypeTvShows();
}

export function newContentLabel(kind: MediaCardItem["newContent"]): string | undefined {
	if (kind === "episodes") return t().badgeNewSeason();
	if (kind === "title") return t().badgeRecentlyAdded();
	return undefined;
}
