import type { MetadataDetailsView, MetadataWithRelation, SelectFields } from "@reelvault/sdk/common";
import type { CastFields, MetadataDetailsFields, SeasonsViewFields } from "@/common/api/queries/fields";
import { pickImageUrl, resolveImageUrl } from "@/common/lib/media-images";

export type DetailsMetadata = SelectFields<MetadataWithRelation, MetadataDetailsFields>;

export type DetailsViewData = MetadataDetailsView<MetadataDetailsFields, "mediaFiles" | "smartPlay" | "userState">;

export type DetailsSeasons = MetadataDetailsView<SeasonsViewFields, "seasons">["seasons"];

const CAST_LIMIT = 20;

export interface EpisodeProgressInfo {
	percent: number;
	watched: boolean;
}

export function episodeProgress(episodeId: string, progress: DetailsViewData["userState"]["progress"]): EpisodeProgressInfo | null {
	const entry = progress?.episodes[episodeId];
	if (entry === undefined) return null;
	if (entry.status === "watched") return { percent: 100, watched: true };
	const fileProgress = entry.progress;
	if (fileProgress === null || fileProgress.duration <= 0) return null;
	return { percent: Math.min(100, (fileProgress.position / fileProgress.duration) * 100), watched: false };
}

export type DetailsUserProgress = DetailsViewData["userState"]["progress"];

type DetailsFileStatus = NonNullable<DetailsUserProgress>["fileProgress"][string];

export function resumePercent(progress: DetailsUserProgress, mediaFileId: string | undefined): number {
	if (progress === null || mediaFileId === undefined) return 0;
	const fileStatuses: Partial<Record<string, DetailsFileStatus>> = progress.fileProgress;
	const entry = fileStatuses[mediaFileId]?.progress ?? progress.progress;
	if (entry === null || entry.mediaFileId !== mediaFileId || entry.duration <= 0) return 0;
	return Math.min(100, (entry.position / entry.duration) * 100);
}

export function formatRuntime(minutes: number | null): string {
	if (minutes === null) return "";
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export function runtimeMinutesFromSeconds(durationSeconds: number | null): number | null {
	return durationSeconds !== null && durationSeconds >= 60 ? Math.round(durationSeconds / 60) : null;
}

function genreSummary(genres: ReadonlyArray<{ name: string }>): string {
	return genres
		.slice(0, 3)
		.map((genre) => genre.name)
		.join(", ");
}

export type DetailsCast = SelectFields<MetadataWithRelation, CastFields>["cast"];

type CastEntry = DetailsCast[number];

export function castMembers(entries: DetailsCast) {
	const seen = new Set<string>();
	const members: Array<{ person: NonNullable<CastEntry["data"]>; character: CastEntry["character"] }> = [];
	for (const entry of entries) {
		if (members.length >= CAST_LIMIT) break;
		if (entry.data === null || seen.has(entry.data.id)) continue;
		seen.add(entry.data.id);
		members.push({ person: entry.data, character: entry.character });
	}
	return members;
}

export function watchableFileIds(view: DetailsViewData | undefined, seasons: DetailsSeasons): string[] {
	if (view === undefined) return [];
	if (view.metadata.type === "tv_show") {
		return seasons.flatMap((season) => season.episodes.flatMap((episode) => episode.mediaFiles.map((file) => file.id)));
	}
	return view.mediaFiles.map((file) => file.id);
}

export function firstPlayableFile<T extends { isDefault: boolean }>(files: readonly T[]): T | undefined {
	return files.find((file) => file.isDefault) ?? files.at(0);
}

interface PlayTarget {
	mediaFileId: string | undefined;
	resumeFileId: string | undefined;
}

function resolvePlayTarget(view: DetailsViewData | undefined): PlayTarget {
	const mediaFile = firstPlayableFile(view?.mediaFiles ?? []);
	const smartPlay = view?.smartPlay ?? null;
	return {
		mediaFileId: smartPlay?.mediaFileId ?? mediaFile?.id,
		resumeFileId: smartPlay !== null && smartPlay.type !== "new" ? smartPlay.mediaFileId : undefined,
	};
}

export interface DetailsHeroModelOptions {
	backdropWidth: number;
	posterWidth: number;
	seriesLabel?: string;
}

export interface DetailsHeroModel {
	backdropUrl: string | undefined;
	posterUrl: string | undefined;
	backdropOrPosterUrl: string | undefined;
	year: string;
	durationMinutes: number | null;
	durationLabel: string;
	metaParts: string[];
	ratingLabel: string | undefined;
	playTarget: PlayTarget;
}

export function detailsHeroModel(data: DetailsViewData, serverUrl: string | undefined, options: DetailsHeroModelOptions): DetailsHeroModel {
	const { metadata } = data;
	const backdrop = metadata.images.find((image) => image.data !== null && image.imageType === "backdrop");
	const backdropUrl =
		backdrop?.data !== undefined && backdrop.data !== null
			? resolveImageUrl(serverUrl, backdrop.data.id, { width: options.backdropWidth })
			: undefined;
	const posterUrl = pickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: options.posterWidth });
	const year = metadata.releaseDate.slice(0, 4);
	const durationMinutes = runtimeMinutesFromSeconds(data.mediaFiles.at(0)?.duration ?? null);
	const durationLabel = formatRuntime(durationMinutes);
	const typeOrRuntime = metadata.type === "tv_show" ? (options.seriesLabel ?? "") : durationLabel;
	return {
		backdropUrl,
		posterUrl,
		backdropOrPosterUrl: backdropUrl ?? posterUrl,
		year,
		durationMinutes,
		durationLabel,
		metaParts: [year, typeOrRuntime, genreSummary(metadata.genres)].filter((part) => part.length > 0),
		ratingLabel: metadata.rating.avgScore > 0 ? metadata.rating.avgScore.toFixed(1) : undefined,
		playTarget: resolvePlayTarget(data),
	};
}
