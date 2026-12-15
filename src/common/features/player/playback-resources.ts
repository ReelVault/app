import type {
	EpisodeByIdQuery,
	EpisodeByIdResponse,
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
	UpNextResponse,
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
export type PlaybackProgressAggregate = Pick<MetadataPlaybackProgressItem, "progress" | "fileProgress">;

export interface PlaybackEssentials {
	mediaFile: PlaybackMediaResource;
	title: string;
	progress: PlaybackProgressItem | null;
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
	getUpNext: (metadataId: string) => Promise<UpNextResponse>;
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

const RESUME_TAIL_SECONDS = 5;

export function resumeTargetFor(progress: PlaybackProgressItem | null): number {
	if (progress === null || progress.completed) return 0;
	if (progress.position <= 1 || progress.duration <= progress.position + RESUME_TAIL_SECONDS) return 0;
	return progress.position;
}

export function audioStreamIndexFor(progress: PlaybackProgressItem | null): number | undefined {
	return typeof progress?.audioStreamIndex === "number" ? progress.audioStreamIndex : undefined;
}

export function toPlaybackEpisode(episode: PlaybackEpisodeResponse): PlaybackEpisode {
	return { episodeNumber: episode.episodeNumber, title: episode.title };
}

export function selectNextEpisode(upNext: Pick<UpNextResponse, "data">, currentEpisodeId: string | null): PlaybackNextEpisode | null {
	const entries = upNext.data;
	const currentIndex = currentEpisodeId === null ? -1 : entries.findIndex((entry) => entry.episodeId === currentEpisodeId);
	const startIndex = currentIndex >= 0 ? currentIndex + 1 : 0;
	for (let index = startIndex; index < entries.length; index += 1) {
		const entry = entries[index];
		if (entry.mediaFileId !== null) return { mediaFileId: entry.mediaFileId, episodeId: entry.episodeId };
	}
	return null;
}

export async function loadPlaybackEssentials(source: PlaybackEssentialsSource, mediaFileId: string): Promise<PlaybackEssentials> {
	const mediaFile = toPlaybackMediaResource(await source.getMediaFile(mediaFileId));
	const [metadata, progress] = await Promise.all([
		source.getTitleMetadata(mediaFile.metadataId),
		source.getPlaybackProgress(mediaFile.metadataId),
	]);
	return {
		mediaFile,
		title: metadata.title,
		progress: selectPlaybackProgress(progress, mediaFile),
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
				() => source.getUpNext(mediaFile.metadataId),
				(upNext) => {
					apply.nextEpisode(selectNextEpisode(upNext, episodeId));
				},
				isCancelled,
			),
		);
	}
	await Promise.all(tasks);
}
