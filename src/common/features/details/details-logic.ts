import type {
	EpisodeWithRelations,
	MediaFileWithRelation,
	MetadataByIdResponse,
	MetadataPlaybackProgressItem,
	MetadataState,
	ResourceActions,
	Season,
	SmartPlaySuggestion,
} from "@reelvault/sdk/common";
import type { SelectFields } from "@reelvault/sdk/common/fields";

import type {
	CastFields,
	DetailsEpisodeFields,
	DetailsMediaFileFields,
	DetailsSeasonFields,
	MetadataDetailsFields,
} from "@/common/api/queries/fields";
import { resolveAction, type ResolvedAction } from "@/common/features/viewer/viewer-logic";
import { formatMinutes } from "@/common/lib/duration";
import { pickImageUrl, resolveImageUrl } from "@/common/lib/media-images";

// Exactly the by-id response under the details fields projection: the SDK types every
// `include` fragment (`state`, `images`, `genres`, `collection`) as optional, so consumers guard.
export type DetailsMetadata = MetadataByIdResponse<MetadataDetailsFields>;

export type DetailsMediaFile = SelectFields<MediaFileWithRelation, DetailsMediaFileFields>;

type DetailsEpisode = SelectFields<EpisodeWithRelations, DetailsEpisodeFields>;

type DetailsSeason = SelectFields<Season, DetailsSeasonFields> & { episodes: DetailsEpisode[] };

export type DetailsSeasons = DetailsSeason[];

/** The season the picker shows: the selected index, or the first season when the index is out of range. */
export function selectedSeasonId(seasons: ReadonlyArray<{ id: string }>, selectedSeasonIndex: number): string | undefined {
	return (seasons.at(selectedSeasonIndex) ?? seasons.at(0))?.id;
}

const CAST_LIMIT = 20;

export interface EpisodeProgressInfo {
	percent: number;
	watched: boolean;
}

export type WatchedToggleLabelKey = "detailsWatchedAction" | "detailsUnwatchAction" | "detailsMarkAllWatched";

export interface WatchedToggleModel {
	active: boolean;
	intent: "mark" | "unmark";
	labelKey: WatchedToggleLabelKey;
}

/**
 * The title's watched action, decided by the server aggregate status. Only a fully
 * watched title offers unmark; an in-progress series offers an explicit mark-all
 * instead of a destructive unmark of its partial progress.
 */
export function watchedToggleModel(status: MetadataState["status"] | undefined, wholeSeries: boolean): WatchedToggleModel | null {
	if (status === undefined) return null;
	if (status === "watched") return { active: true, intent: "unmark", labelKey: "detailsUnwatchAction" };
	if (status === "in_progress") {
		return { active: false, intent: "mark", labelKey: wholeSeries ? "detailsMarkAllWatched" : "detailsWatchedAction" };
	}
	return { active: false, intent: "mark", labelKey: "detailsWatchedAction" };
}

export function episodeProgress(episodeId: string, progress: DetailsUserProgress): EpisodeProgressInfo | null {
	const entry = progress.episodes?.[episodeId];
	if (entry === undefined) return null;
	if (entry.status === "watched") return { percent: 100, watched: true };
	const fileProgress = entry.progress;
	if (fileProgress === null || fileProgress.duration <= 0) return null;
	return { percent: Math.min(100, (fileProgress.position / fileProgress.duration) * 100), watched: false };
}

/** The title progress the details screens read; the per-file and per-episode records are requested includes. */
export type DetailsUserProgress = MetadataPlaybackProgressItem;

/** The three auxiliary reads behind the details hero, already unwrapped to the values the screens draw. */
export interface DetailsProgressSource {
	getPlaybackProgress: (metadataId: string) => Promise<DetailsUserProgress>;
	getSmartPlay: (metadataId: string) => Promise<SmartPlaySuggestion | null>;
	listRating: (metadataId: string) => Promise<number | null>;
}

export interface DetailsProgressData {
	progress: DetailsUserProgress | undefined;
	smartPlay: SmartPlaySuggestion | null | undefined;
	rating: number | null;
	/** The progress or smart-play read failed; screens explain the disabled/stale Play from this. A failed rating read alone is not a playback failure. */
	playbackFailed: boolean;
}

/**
 * Loads playback progress, the smart-play suggestion and the rating bucket in
 * parallel, settling each read on its own: a failed auxiliary read (the
 * rating) degrades to its fallback instead of discarding a successful
 * smart-play answer, and a failed progress/suggestion read is flagged in
 * `playbackFailed` while the reads that landed keep their values.
 */
export async function loadDetailsProgress(source: DetailsProgressSource, metadataId: string): Promise<DetailsProgressData> {
	const [progressResult, smartPlayResult, ratingResult] = await Promise.allSettled([
		(async () => source.getPlaybackProgress(metadataId))(),
		(async () => source.getSmartPlay(metadataId))(),
		(async () => source.listRating(metadataId))(),
	]);
	return {
		progress: progressResult.status === "fulfilled" ? progressResult.value : undefined,
		smartPlay: smartPlayResult.status === "fulfilled" ? smartPlayResult.value : undefined,
		rating: ratingResult.status === "fulfilled" ? ratingResult.value : null,
		playbackFailed: progressResult.status === "rejected" || smartPlayResult.status === "rejected",
	};
}

export function resumePercent(progress: DetailsUserProgress, mediaFileId: string | undefined): number {
	if (mediaFileId === undefined) return 0;
	const entry = progress.fileProgress?.[mediaFileId]?.progress ?? progress.progress;
	if (entry === null || entry.mediaFileId !== mediaFileId || entry.duration <= 0) return 0;
	return Math.min(100, (entry.position / entry.duration) * 100);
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

export type DetailsCast = SelectFields<MetadataByIdResponse, CastFields>["cast"];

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

export function watchableFileIds(metadata: DetailsMetadata, files: readonly DetailsMediaFile[], seasons: DetailsSeasons): string[] {
	if (metadata.type === "tv_show") {
		return seasons.flatMap((season) => season.episodes.flatMap((episode) => episode.mediaFiles.map((file) => file.id)));
	}
	return files.map((file) => file.id);
}

/**
 * The server-chosen file among an episode's versions. A present
 * `preferredMediaFileId` is authoritative: a string selects that file and
 * null means no playable file, so neither case falls back to a local guess.
 * Only an absent field (an older server, or a projection that did not ask
 * for it) keeps the previous `isDefault ?? files[0]` selection.
 */
export function preferredPlayableFile<T extends { id: string; isDefault: boolean }>(
	files: readonly T[],
	preferredMediaFileId: string | null | undefined,
): T | undefined {
	if (preferredMediaFileId !== undefined) {
		if (preferredMediaFileId === null) return undefined;
		return files.find((file) => file.id === preferredMediaFileId);
	}
	return files.find((file) => file.isDefault) ?? files.at(0);
}

/**
 * Episodes grouped under their season, in the order the server sent both lists.
 * The server applies the active profile's episode order and specials policy to
 * the scoped episodes read, so grouping must not re-sort or filter episodes.
 */
export function groupEpisodesBySeason<S extends { id: string }, E extends { seasonId: string }>(
	seasons: readonly S[],
	episodes: readonly E[],
): Array<S & { episodes: E[] }> {
	const episodesBySeason = new Map<string, E[]>();
	for (const episode of episodes) {
		const grouped = episodesBySeason.get(episode.seasonId);
		if (grouped === undefined) episodesBySeason.set(episode.seasonId, [episode]);
		else grouped.push(episode);
	}
	return seasons.map((season) => ({ ...season, episodes: episodesBySeason.get(season.id) ?? [] }));
}

/** The first `visibleCount` episodes; expanding a long season mounts them in pages, never all at once. */
export function episodeWindow<T>(episodes: readonly T[], visibleCount: number): T[] {
	return episodes.slice(0, Math.max(0, visibleCount));
}

interface PlayTarget {
	mediaFileId: string | undefined;
	resumeFileId: string | undefined;
}

export type PlaybackLoadFailure = "blocked" | "stale";

/**
 * A failed playback query needs a visible reason either way: it explains a disabled Play
 * (`blocked`), or warns that the retained rating/progress data is stale (`stale`).
 */
export function playbackLoadFailure(playDisabled: boolean, progressFailed: boolean, mediaFilesFailed: boolean): PlaybackLoadFailure | null {
	if (!(progressFailed || mediaFilesFailed)) return null;
	return playDisabled ? "blocked" : "stale";
}

export function resolvePlayTarget(
	files: readonly DetailsMediaFile[],
	preferredMediaFileId: string | null | undefined,
	smartPlay: SmartPlaySuggestion | null | undefined,
): PlayTarget {
	// Undefined smartPlay means the suggestion request has not landed yet; play stays disabled
	// until it does, so no file ever pre-empts a resume/next-episode target.
	if (smartPlay === undefined) return { mediaFileId: undefined, resumeFileId: undefined };
	if (smartPlay !== null) {
		// Only a positive server resume position earns the Resume label. Null,
		// 0 and absent (unresolved on a 1.7 server, which always resolves one)
		// all start from the beginning, so none of them claims a resume — the
		// suggestion type alone never decides the label.
		const serverResume = smartPlay.resumePositionSeconds;
		const resumeFileId = typeof serverResume === "number" && serverResume > 0 ? smartPlay.mediaFileId : undefined;
		return { mediaFileId: smartPlay.mediaFileId, resumeFileId };
	}
	// A null suggestion is the server saying there is no target; the only other
	// server-provided target is an episode's preferred file. For a movie there
	// is none, and an absent preferred field must not revive a local guess.
	if (preferredMediaFileId === undefined) return { mediaFileId: undefined, resumeFileId: undefined };
	return { mediaFileId: preferredPlayableFile(files, preferredMediaFileId)?.id, resumeFileId: undefined };
}

export interface TitleActionGates {
	play: ResolvedAction;
	download: ResolvedAction;
}

/**
 * The hero gates from the title's server decisions alone. The server's download
 * decision already carries every refusal (including a disabled-downloads
 * profile), so no client capability slice may veto it on top.
 */
export function titleActionGates(actions: ResourceActions | undefined): TitleActionGates {
	return {
		play: resolveAction(actions, "play"),
		download: resolveAction(actions, "download"),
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
	playTarget: PlayTarget;
}

export function detailsHeroModel(
	metadata: DetailsMetadata,
	files: readonly DetailsMediaFile[],
	seasons: DetailsSeasons,
	smartPlay: SmartPlaySuggestion | null | undefined,
	serverUrl: string | undefined,
	options: DetailsHeroModelOptions,
): DetailsHeroModel {
	const backdrop = metadata.images?.find((image) => image.data !== null && image.imageType === "backdrop");
	const backdropUrl =
		backdrop?.data !== undefined && backdrop.data !== null
			? resolveImageUrl(serverUrl, backdrop.data.id, { width: options.backdropWidth })
			: undefined;
	const posterUrl = pickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: options.posterWidth });
	const year = metadata.releaseDate.slice(0, 4);
	// A series has no top-level files: its duration and play fallback come from the first episode.
	const heroEpisode = metadata.type === "tv_show" ? seasons.at(0)?.episodes.at(0) : undefined;
	const heroFiles = heroEpisode?.mediaFiles ?? (metadata.type === "tv_show" ? [] : files);
	const durationMinutes = runtimeMinutesFromSeconds(heroFiles.at(0)?.duration ?? null);
	const durationLabel = durationMinutes === null ? "" : formatMinutes(durationMinutes);
	const typeOrRuntime = metadata.type === "tv_show" ? (options.seriesLabel ?? "") : durationLabel;
	return {
		backdropUrl,
		posterUrl,
		backdropOrPosterUrl: backdropUrl ?? posterUrl,
		year,
		durationMinutes,
		durationLabel,
		metaParts: [year, typeOrRuntime, genreSummary(metadata.genres ?? [])].filter((part) => part.length > 0),
		playTarget: resolvePlayTarget(heroFiles, heroEpisode?.preferredMediaFileId, smartPlay),
	};
}
