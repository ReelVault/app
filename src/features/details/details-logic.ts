import type { MetadataDetailsViewResponse } from "@reelvault/sdk/common";

const CAST_LIMIT = 20;

export interface EpisodeProgressInfo {
	percent: number;
	watched: boolean;
}

export function episodeProgress(
	episodeId: string,
	progress: MetadataDetailsViewResponse["userState"]["progress"],
): EpisodeProgressInfo | null {
	const entry = progress?.episodes[episodeId];
	if (entry === undefined) return null;
	if (entry.status === "watched") return { percent: 100, watched: true };
	const fileProgress = entry.progress;
	if (fileProgress === null || fileProgress.duration <= 0) return null;
	return { percent: Math.min(100, (fileProgress.position / fileProgress.duration) * 100), watched: false };
}

export function formatRuntime(minutes: number | null): string {
	if (minutes === null) return "";
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export function castMembers(entries: MetadataDetailsViewResponse["metadata"]["cast"]) {
	return entries
		.flatMap((entry) => (entry.data === null ? [] : [{ person: entry.data, character: entry.character }]))
		.filter((entry, index, all) => all.findIndex((item) => item.person.id === entry.person.id) === index)
		.slice(0, CAST_LIMIT);
}

export function watchableFileIds(view: MetadataDetailsViewResponse | undefined): string[] {
	if (view === undefined) return [];
	if (view.metadata.type === "tv_show") {
		return view.seasons.flatMap((season) => season.episodes.flatMap((episode) => episode.mediaFiles.map((file) => file.id)));
	}
	return view.mediaFiles.map((file) => file.id);
}

export function firstPlayableFile<T extends { isDefault: boolean }>(files: readonly T[]): T | undefined {
	return files.find((file) => file.isDefault) ?? files.at(0);
}

export interface PlayTarget {
	mediaFileId: string | undefined;
	resumeFileId: string | undefined;
}

export function resolvePlayTarget(view: MetadataDetailsViewResponse | undefined): PlayTarget {
	const mediaFile = firstPlayableFile(view?.mediaFiles ?? []);
	const smartPlay = view?.smartPlay ?? null;
	return {
		mediaFileId: smartPlay?.mediaFileId ?? mediaFile?.id,
		resumeFileId: smartPlay !== null && smartPlay.type !== "new" ? smartPlay.mediaFileId : undefined,
	};
}
