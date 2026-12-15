import type {
	EpisodeByIdQuery,
	EpisodeByIdResponse,
	EpisodeNeighborsResponse,
	MediaChapter,
	MediaFileByIdQuery,
	MediaFileByIdResponse,
	MediaFilePreferences,
	MediaMarker,
	Metadata,
	MetadataByIdQuery,
	MetadataByIdResponse,
	MetadataPlaybackProgressItem,
	MetadataPlaybackProgressQuery,
	Page,
	PlaybackProgressItem,
	Subtitle,
	SubtitleFilters,
} from "@reelvault/sdk/common";
import { defineFields } from "@reelvault/sdk/common/fields";
import { noop } from "@/common/lib/noop";

export const playbackTitleFields = defineFields<Metadata>()("title");

export function mediaStreamsQuery(): MediaFileByIdQuery {
	return { include: ["streams"] };
}

export function playbackTitleQuery(): MetadataByIdQuery<typeof playbackTitleFields> {
	return { fields: playbackTitleFields };
}

export function playbackProgressQuery(metadataId: string): MetadataPlaybackProgressQuery {
	return { metadataId, include: ["fileProgress"] };
}

export function episodeDetailsQuery(): EpisodeByIdQuery {
	return { include: ["mediaFiles"] };
}

export function subtitleListQuery(mediaFileId: string): SubtitleFilters {
	return { mediaFileId };
}

type AudioStream = NonNullable<MediaFileByIdResponse["audioStreams"]>[number];

export type PlaybackMediaFileResponse = Pick<MediaFileByIdResponse, "id" | "metadataId" | "episodeId" | "duration" | "audioStreams">;

export interface PlaybackMediaResource {
	id: string;
	metadataId: string;
	episodeId: string | null;
	duration: number | null;
	audioStreams: AudioStream[];
}

export type PlaybackTitleMetadata = Pick<MetadataByIdResponse<typeof playbackTitleFields>, "title">;
export type PlaybackProgressAggregate = Pick<MetadataPlaybackProgressItem, "progress" | "fileProgress" | "resumePositionSeconds">;

export interface PlaybackEssentials {
	mediaFile: PlaybackMediaResource;
	title: string;
	progress: PlaybackProgressItem | null;
	/** Server-decided start position in seconds (0 = from the beginning), resolved by `resumeTargetFor`. */
	resumePositionSeconds: number;
}

export interface PlaybackEssentialsSource {
	getMediaFile: (mediaFileId: string) => Promise<PlaybackMediaFileResponse>;
	getTitleMetadata: (metadataId: string) => Promise<PlaybackTitleMetadata>;
	getPlaybackProgress: (metadataId: string) => Promise<PlaybackProgressAggregate>;
}

export interface PlaybackEpisode {
	episodeNumber: number;
	title: string | null;
}

export interface PlaybackNextEpisode {
	mediaFileId: string;
	episodeId: string;
}

export type PlaybackEpisodeResponse = Pick<EpisodeByIdResponse, "episodeNumber" | "title">;
type PlaybackSubtitlePage = Pick<Page<Subtitle>, "data">;
type PlaybackPreferencesResponse = Pick<MediaFilePreferences, "subtitleDelayMs">;

export interface PlaybackBackgroundSource {
	getEpisode: (episodeId: string) => Promise<PlaybackEpisodeResponse>;
	listMarkers: (mediaFileId: string) => Promise<MediaMarker[]>;
	listChapters: (mediaFileId: string) => Promise<MediaChapter[]>;
	listSubtitles: (mediaFileId: string) => Promise<PlaybackSubtitlePage>;
	getNeighbors: (episodeId: string) => Promise<Pick<EpisodeNeighborsResponse, "next">>;
	getPreferences: (mediaFileId: string) => Promise<PlaybackPreferencesResponse>;
}

export interface PlaybackBackgroundApply {
	episode: (episode: PlaybackEpisode) => void;
	markers: (markers: MediaMarker[]) => void;
	chapters: (chapters: MediaChapter[]) => void;
	subtitles: (subtitles: Subtitle[]) => void;
	nextEpisode: (nextEpisode: PlaybackNextEpisode | null) => void;
	subtitleDelayMs: (delayMs: number) => void;
}

export interface PlaybackBackgroundTarget {
	mediaFile: PlaybackMediaResource;
	isCancelled: () => boolean;
}

export function toPlaybackMediaResource(mediaFile: PlaybackMediaFileResponse): PlaybackMediaResource {
	return {
		id: mediaFile.id,
		metadataId: mediaFile.metadataId,
		episodeId: mediaFile.episodeId,
		duration: mediaFile.duration,
		audioStreams: mediaFile.audioStreams ?? [],
	};
}

function selectCompatibleProgress(
	candidates: ReadonlyArray<PlaybackProgressItem | null | undefined>,
	mediaFileDuration: number | null,
): PlaybackProgressItem | null {
	const openedDuration = mediaFileDuration ?? 0;
	for (const candidate of candidates) {
		if (candidate === null || candidate === undefined) continue;
		const savedDuration = candidate.duration;
		if (savedDuration <= 0 || openedDuration <= 0 || Math.abs(savedDuration - openedDuration) <= 2) return candidate;
	}
	return null;
}

export function selectPlaybackProgress(
	progress: PlaybackProgressAggregate,
	mediaFile: Pick<PlaybackMediaResource, "id" | "duration">,
): PlaybackProgressItem | null {
	return selectCompatibleProgress([progress.progress, progress.fileProgress?.[mediaFile.id]?.progress], mediaFile.duration);
}

// Only for servers that predate `resumePositionSeconds` (absent field): the
// previous local rule, kept so an older server still resumes sensibly.
const LEGACY_RESUME_TAIL_SECONDS = 5;

/**
 * The start position for playback. A present server value is authoritative —
 * a number (>= 0) seek target, null = start from the beginning — and never
 * re-derived locally. An absent value falls back to the legacy local rule
 * over the selected progress, solely for old servers during rollout.
 */
export function resumeTargetFor(serverResumePositionSeconds: number | null | undefined, progress: PlaybackProgressItem | null): number {
	if (serverResumePositionSeconds !== undefined) return serverResumePositionSeconds ?? 0;
	if (progress === null || progress.completed) return 0;
	if (progress.position <= 1 || progress.duration <= progress.position + LEGACY_RESUME_TAIL_SECONDS) return 0;
	return progress.position;
}

export function audioStreamIndexFor(progress: PlaybackProgressItem | null): number | undefined {
	return typeof progress?.audioStreamIndex === "number" ? progress.audioStreamIndex : undefined;
}

export function toPlaybackEpisode(episode: PlaybackEpisodeResponse): PlaybackEpisode {
	return { episodeNumber: episode.episodeNumber, title: episode.title };
}

// The next episode after the playing one comes from the server-owned
// neighbors read, in the profile's effective order (ordering, specials
// policy, season boundaries). The up-next window starts at the
// resume/first-unwatched point and is capped, so it cannot answer this when
// the playing episode is outside it. A failed/absent neighbor read leaves
// next unset (see loadSection) rather than substituting another episode.
export function selectNextEpisode(neighbors: Pick<EpisodeNeighborsResponse, "next">): PlaybackNextEpisode | null {
	const next = neighbors.next;
	if (!next?.mediaFileId) return null;
	return { mediaFileId: next.mediaFileId, episodeId: next.episodeId };
}

export async function loadPlaybackEssentials(source: PlaybackEssentialsSource, mediaFileId: string): Promise<PlaybackEssentials> {
	const mediaFile = toPlaybackMediaResource(await source.getMediaFile(mediaFileId));
	const [metadata, progress] = await Promise.all([
		source.getTitleMetadata(mediaFile.metadataId),
		source.getPlaybackProgress(mediaFile.metadataId),
	]);
	const selectedProgress = selectPlaybackProgress(progress, mediaFile);
	// The opened file's own server resume wins; the title-level value applies
	// only to a movie (no episode), never across episodes of a series.
	let serverResumePositionSeconds = progress.fileProgress?.[mediaFile.id]?.resumePositionSeconds;
	if (serverResumePositionSeconds === undefined && mediaFile.episodeId === null) {
		serverResumePositionSeconds = progress.resumePositionSeconds;
	}
	return {
		mediaFile,
		title: metadata.title,
		progress: selectedProgress,
		resumePositionSeconds: resumeTargetFor(serverResumePositionSeconds, selectedProgress),
	};
}

async function loadSection<T>(request: () => Promise<T>, apply: (value: T) => void, isCancelled: () => boolean): Promise<void> {
	try {
		const value = await request();
		if (!isCancelled()) apply(value);
	} catch {
		// Background sections degrade to their defaults; a failure never blocks playback.
		noop();
	}
}

export async function loadPlaybackBackground(
	source: PlaybackBackgroundSource,
	target: PlaybackBackgroundTarget,
	apply: PlaybackBackgroundApply,
): Promise<void> {
	if (target.isCancelled()) return;
	const { mediaFile, isCancelled } = target;
	const tasks = [
		loadSection(() => source.listMarkers(mediaFile.id), apply.markers, isCancelled),
		loadSection(() => source.listChapters(mediaFile.id), apply.chapters, isCancelled),
		loadSection(
			() => source.listSubtitles(mediaFile.id),
			(page) => {
				apply.subtitles(page.data);
			},
			isCancelled,
		),
		loadSection(
			() => source.getPreferences(mediaFile.id),
			(preferences) => {
				apply.subtitleDelayMs(preferences.subtitleDelayMs);
			},
			isCancelled,
		),
	];
	if (mediaFile.episodeId !== null) {
		const episodeId = mediaFile.episodeId;
		tasks.push(
			loadSection(
				() => source.getEpisode(episodeId),
				(episode) => {
					apply.episode(toPlaybackEpisode(episode));
				},
				isCancelled,
			),
			loadSection(
				() => source.getNeighbors(episodeId),
				(neighbors) => {
					apply.nextEpisode(selectNextEpisode(neighbors));
				},
				isCancelled,
			),
		);
	}
	await Promise.all(tasks);
}
