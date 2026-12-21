import type {
	Episode,
	EpisodeByIdQuery,
	EpisodeByIdResponse,
	EpisodeNeighborsResponse,
	MediaChapter,
	MediaFile,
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
import { progressDurationFits, selectCompatibleProgress } from "@reelvault/sdk/common/playback-progress.utils";

import { noop } from "@/common/lib/noop";

export const playbackTitleFields = defineFields<Metadata>()("title");

const playbackMediaFileFields = defineFields<MediaFile>()("id", "metadataId", "episodeId", "duration");

const playbackEpisodeFields = defineFields<Episode>()("id", "seasonId", "episodeNumber", "title");

export function mediaStreamsQuery(): MediaFileByIdQuery<typeof playbackMediaFileFields> {
	return { fields: playbackMediaFileFields, include: ["streams"] };
}

export function playbackTitleQuery(): MetadataByIdQuery<typeof playbackTitleFields> {
	return { fields: playbackTitleFields };
}

export function playbackProgressQuery(metadataId: string): MetadataPlaybackProgressQuery {
	return { metadataId, include: ["fileProgress"] };
}

export function episodeDetailsQuery(): EpisodeByIdQuery<typeof playbackEpisodeFields> {
	return { fields: playbackEpisodeFields };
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
	progress: PlaybackProgressItem | null;
	/** Server-decided start position in seconds (0 = from the beginning), resolved by `resumeTargetFor`. */
	resumePositionSeconds: number;
}

export interface PlaybackEssentialsSource {
	getMediaFile: (mediaFileId: string) => Promise<PlaybackMediaFileResponse>;
	getPlaybackProgress: (metadataId: string) => Promise<PlaybackProgressAggregate>;
	/** The profile's resume-rewind preference in seconds; absent or unreadable means no rewind. */
	getResumeRewindSeconds?: () => Promise<number | undefined>;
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
	getTitleMetadata: (metadataId: string) => Promise<PlaybackTitleMetadata>;
	getEpisode: (episodeId: string) => Promise<PlaybackEpisodeResponse>;
	listMarkers: (mediaFileId: string) => Promise<MediaMarker[]>;
	listChapters: (mediaFileId: string) => Promise<MediaChapter[]>;
	listSubtitles: (mediaFileId: string) => Promise<PlaybackSubtitlePage>;
	getNeighbors: (episodeId: string) => Promise<Pick<EpisodeNeighborsResponse, "next">>;
	getPreferences: (mediaFileId: string) => Promise<PlaybackPreferencesResponse>;
}

export interface PlaybackBackgroundApply {
	title: (title: string) => void;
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
	/** Only surfaces that render episode context (TV) opt into the episode read; the neighbors read is needed by every surface. */
	includeEpisode: boolean;
	/** Only surfaces that render the title (TV) opt into the title read. */
	includeTitle: boolean;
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

// Compatibility (including unknown durations fitting) is the SDK's shared
// rule; this wrapper only fixes the candidate order for audio-stream selection.
export function selectPlaybackProgress(
	progress: PlaybackProgressAggregate,
	mediaFile: Pick<PlaybackMediaResource, "id" | "duration">,
): PlaybackProgressItem | null {
	return selectCompatibleProgress([progress.progress, progress.fileProgress?.[mediaFile.id]?.progress], mediaFile.duration);
}

/**
 * The start position for playback, decided by the server. A present value is
 * authoritative — a number (>= 0) seek target, null = start from the
 * beginning. An absent value means the server has not resolved a resume
 * target (never the case on a 1.7 server, which always resolves one), so
 * playback starts from the beginning; the client never re-derives a resume
 * point (near-end, completed, position) from raw progress. The viewer's
 * resume-rewind preference is the one local adjustment, floored at the
 * beginning; an absent preference is the shipped default of zero seconds.
 */
export function resumeTargetFor(serverResumePositionSeconds: number | null | undefined, resumeRewindSeconds?: number): number {
	return Math.max(0, (serverResumePositionSeconds ?? 0) - Math.max(0, resumeRewindSeconds ?? 0));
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
	// The rewind preference only adjusts the start; an unreadable one must not block playback.
	const loadResumeRewindSeconds = async (): Promise<number | undefined> => {
		let resumeRewindSeconds: number | undefined;
		try {
			resumeRewindSeconds = await source.getResumeRewindSeconds?.();
		} catch {
			resumeRewindSeconds = undefined;
		}
		return resumeRewindSeconds;
	};
	const [progress, resumeRewindSeconds] = await Promise.all([source.getPlaybackProgress(mediaFile.metadataId), loadResumeRewindSeconds()]);
	const selectedProgress = selectPlaybackProgress(progress, mediaFile);
	// The opened file's own server resume wins; the title-level value applies
	// only to a movie (no episode), never across episodes of a series. Either
	// source is refused (treated as start-over, never replaced by the other)
	// when the duration it was saved against no longer fits the opened file —
	// the server resolves these values without the opened file's duration.
	const fileEntry = progress.fileProgress?.[mediaFile.id];
	let serverResumePositionSeconds: number | null | undefined;
	if (fileEntry?.resumePositionSeconds !== undefined) {
		serverResumePositionSeconds = progressDurationFits(fileEntry.progress?.duration, mediaFile.duration)
			? fileEntry.resumePositionSeconds
			: null;
	} else if (mediaFile.episodeId === null) {
		serverResumePositionSeconds = progressDurationFits(progress.progress?.duration, mediaFile.duration)
			? progress.resumePositionSeconds
			: null;
	}
	return {
		mediaFile,
		progress: selectedProgress,
		resumePositionSeconds: resumeTargetFor(serverResumePositionSeconds, resumeRewindSeconds),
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
	if (target.includeTitle) {
		tasks.push(
			loadSection(
				() => source.getTitleMetadata(mediaFile.metadataId),
				(metadata) => {
					apply.title(metadata.title);
				},
				isCancelled,
			),
		);
	}
	if (mediaFile.episodeId !== null) {
		const episodeId = mediaFile.episodeId;
		if (target.includeEpisode) {
			tasks.push(
				loadSection(
					() => source.getEpisode(episodeId),
					(episode) => {
						apply.episode(toPlaybackEpisode(episode));
					},
					isCancelled,
				),
			);
		}
		tasks.push(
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
