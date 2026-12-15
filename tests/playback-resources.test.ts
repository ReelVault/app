import { describe, expect, test } from "bun:test";
import type { MediaChapter, MediaMarker, PlaybackProgressItem, Subtitle, UpNextResponse } from "@reelvault/sdk/common";
import {
	audioStreamIndexFor,
	episodeDetailsQuery,
	loadPlaybackBackground,
	loadPlaybackEssentials,
	mediaStreamsQuery,
	type PlaybackBackgroundApply,
	type PlaybackBackgroundSource,
	type PlaybackEssentials,
	type PlaybackEssentialsSource,
	type PlaybackMediaFileResponse,
	type PlaybackMediaResource,
	type PlaybackNextEpisode,
	type PlaybackProgressAggregate,
	type PlaybackTitleMetadata,
	playbackProgressQuery,
	playbackTitleQuery,
	resumeTargetFor,
	selectNextEpisode,
	selectPlaybackProgress,
	subtitleListQuery,
	toPlaybackEpisode,
	toPlaybackMediaResource,
} from "@/common/features/player/playback-resources";
import { noop } from "@/common/lib/noop";

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveRead!: (value: T) => void;
	const promise = new Promise<T>((resolve) => {
		resolveRead = resolve;
	});
	return { promise, resolve: resolveRead };
}

type AudioStream = PlaybackMediaResource["audioStreams"][number];

function audioStream(overrides: Partial<AudioStream> = {}): AudioStream {
	return {
		mediaFileId: "file-1",
		index: 0,
		codecName: "aac",
		codecLongName: "AAC",
		channels: 2,
		channelLayout: "stereo",
		sampleRate: 48_000,
		bitRate: 128_000,
		language: "en",
		title: null,
		isDefault: true,
		isForced: false,
		isCommentary: false,
		isVisualImpaired: false,
		...overrides,
	};
}

function mediaFile(overrides: Partial<PlaybackMediaFileResponse> = {}): PlaybackMediaFileResponse {
	return {
		id: "file-1",
		metadataId: "meta-1",
		episodeId: null,
		duration: 120,
		audioStreams: [audioStream()],
		...overrides,
	};
}

function mediaResource(overrides: Partial<PlaybackMediaResource> = {}): PlaybackMediaResource {
	return toPlaybackMediaResource(mediaFile(overrides));
}

function progressItem(overrides: Partial<PlaybackProgressItem> = {}): PlaybackProgressItem {
	return {
		mediaFileId: "file-1",
		position: 30,
		duration: 120,
		completed: false,
		audioStreamIndex: 0,
		subtitleId: null,
		updatedAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

function chapter(overrides: Partial<MediaChapter> = {}): MediaChapter {
	return {
		id: "chapter-1",
		title: "Opening",
		startSeconds: 0,
		endSeconds: 30,
		index: 0,
		...overrides,
	};
}

function marker(overrides: Partial<MediaMarker> = {}): MediaMarker {
	return {
		id: "marker-1",
		mediaFileId: "file-1",
		type: "intro",
		startSeconds: 5,
		endSeconds: 35,
		label: null,
		source: "automatic",
		pluginId: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

function subtitle(overrides: Partial<Subtitle> = {}): Subtitle {
	return {
		id: "sub-1",
		mediaFileId: "file-1",
		language: "en",
		label: "English",
		format: "srt",
		type: "external",
		streamIndex: null,
		contentUrl: "/v1/subtitles/sub-1/content",
		extractable: true,
		isDefault: true,
		isForced: false,
		isHearingImpaired: false,
		machineTranslated: false,
		foreignPartsOnly: false,
		fps: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

function upNextEntry(
	episodeId: string,
	mediaFileId: string | null,
	reason: UpNextResponse["data"][number]["reason"] = "next_episode",
): UpNextResponse["data"][number] {
	return {
		episodeId,
		mediaFileId,
		title: episodeId,
		seasonNumber: 1,
		episodeNumber: 1,
		available: mediaFileId !== null,
		resumePositionSeconds: null,
		reason,
	};
}

describe("1.7 playback resource queries", () => {
	test("ask for the media streams, minimal title field, file progress, episode context and subtitle filter", () => {
		expect(mediaStreamsQuery()).toEqual({ include: ["streams"] });
		expect(playbackTitleQuery()).toEqual({ fields: "title" });
		expect(playbackProgressQuery("meta-1")).toEqual({ metadataId: "meta-1", include: ["fileProgress"] });
		expect(episodeDetailsQuery()).toEqual({ include: ["mediaFiles"] });
		expect(subtitleListQuery("file-1")).toEqual({ mediaFileId: "file-1" });
	});
});

describe("toPlaybackMediaResource", () => {
	test("keeps the file identity, duration and audio streams from the streams projection", () => {
		const streams = [audioStream({ index: 0 }), audioStream({ index: 1, language: "pl" })];

		expect(toPlaybackMediaResource(mediaFile({ duration: 5_400, audioStreams: streams }))).toEqual({
			id: "file-1",
			metadataId: "meta-1",
			episodeId: null,
			duration: 5_400,
			audioStreams: streams,
		});
	});

	test("falls back to an empty stream list when streams are absent", () => {
		expect(toPlaybackMediaResource(mediaFile({ audioStreams: undefined })).audioStreams).toEqual([]);
	});
});

describe("selectPlaybackProgress", () => {
	test("prefers compatible title progress over the exact file row, matching the old playback view", () => {
		const titleProgress = progressItem({ mediaFileId: "other-version", position: 42, duration: 120 });
		const exact = progressItem({ mediaFileId: "file-1", position: 10, duration: 120 });

		expect(
			selectPlaybackProgress(
				{ progress: titleProgress, fileProgress: { "file-1": { status: "in_progress", progress: exact } } },
				{ id: "file-1", duration: 120 },
			),
		).toBe(titleProgress);
	});

	test("skips incompatible title progress and uses the exact file row", () => {
		const titleProgress = progressItem({ mediaFileId: "other-version", position: 42, duration: 300 });
		const exact = progressItem({ mediaFileId: "file-1", position: 10, duration: 120 });

		expect(
			selectPlaybackProgress(
				{ progress: titleProgress, fileProgress: { "file-1": { status: "in_progress", progress: exact } } },
				{ id: "file-1", duration: 120 },
			),
		).toBe(exact);
	});

	test("returns null when neither candidate fits the opened file's duration", () => {
		const titleProgress = progressItem({ mediaFileId: "other-version", position: 42, duration: 300 });
		const exact = progressItem({ mediaFileId: "file-1", position: 10, duration: 300 });

		expect(
			selectPlaybackProgress(
				{ progress: titleProgress, fileProgress: { "file-1": { status: "in_progress", progress: exact } } },
				{ id: "file-1", duration: 120 },
			),
		).toBeNull();
	});

	test("reads the per-file row for episodes and returns null when the file has no progress", () => {
		const exact = progressItem({ mediaFileId: "file-episode", position: 15, duration: 600 });
		const aggregate: PlaybackProgressAggregate = {
			progress: null,
			fileProgress: { "file-episode": { status: "in_progress", progress: exact } },
		};

		expect(selectPlaybackProgress(aggregate, { id: "file-episode", duration: 600 })).toBe(exact);
		expect(selectPlaybackProgress({ progress: null, fileProgress: {} }, { id: "file-episode", duration: 600 })).toBeNull();
	});
});

describe("resumeTargetFor", () => {
	test("returns a mid-title position that is not completed", () => {
		expect(resumeTargetFor(progressItem({ position: 42, duration: 120 }))).toBe(42);
	});

	test("ignores completed progress and positions at or before one second", () => {
		expect(resumeTargetFor(progressItem({ position: 42, duration: 120, completed: true }))).toBe(0);
		expect(resumeTargetFor(progressItem({ position: 1, duration: 120 }))).toBe(0);
		expect(resumeTargetFor(progressItem({ position: 0, duration: 120 }))).toBe(0);
		expect(resumeTargetFor(null)).toBe(0);
	});

	test("ignores a position inside the five-second resume tail", () => {
		expect(resumeTargetFor(progressItem({ position: 115, duration: 120 }))).toBe(0);
		expect(resumeTargetFor(progressItem({ position: 114, duration: 120 }))).toBe(114);
	});
});

describe("audioStreamIndexFor", () => {
	test("returns a numeric stream index including zero and ignores absent choices", () => {
		expect(audioStreamIndexFor(progressItem({ audioStreamIndex: 0 }))).toBe(0);
		expect(audioStreamIndexFor(progressItem({ audioStreamIndex: 2 }))).toBe(2);
		expect(audioStreamIndexFor(progressItem({ audioStreamIndex: undefined }))).toBeUndefined();
		expect(audioStreamIndexFor(progressItem({ audioStreamIndex: null }))).toBeUndefined();
		expect(audioStreamIndexFor(null)).toBeUndefined();
	});
});

describe("selectNextEpisode", () => {
	const current = upNextEntry("episode-2", "file-2", "resume");

	test("takes the entry after a resumed current episode", () => {
		const upNext = {
			data: [current, upNextEntry("episode-3", "file-3"), upNextEntry("episode-4", "file-4")],
		};
		expect(selectNextEpisode(upNext, "episode-2")).toEqual({ mediaFileId: "file-3", episodeId: "episode-3" });
	});

	test("takes the first playable entry when the current episode is not in the list", () => {
		const upNext = { data: [upNextEntry("episode-3", null), upNextEntry("episode-4", "file-4")] };
		expect(selectNextEpisode(upNext, "episode-2")).toEqual({ mediaFileId: "file-4", episodeId: "episode-4" });
	});

	test("skips unavailable entries after the current episode and returns null at the end", () => {
		const middle = {
			data: [current, upNextEntry("episode-3", null), upNextEntry("episode-4", "file-4")],
		};
		expect(selectNextEpisode(middle, "episode-2")).toEqual({ mediaFileId: "file-4", episodeId: "episode-4" });
		expect(selectNextEpisode({ data: [current] }, "episode-2")).toBeNull();
		expect(selectNextEpisode({ data: [] }, "episode-2")).toBeNull();
	});
});

describe("toPlaybackEpisode", () => {
	test("keeps only the fields the player header renders", () => {
		expect(toPlaybackEpisode({ episodeNumber: 3, title: "Pilot" })).toEqual({ episodeNumber: 3, title: "Pilot" });
		expect(toPlaybackEpisode({ episodeNumber: 4, title: null })).toEqual({ episodeNumber: 4, title: null });
	});
});

describe("loadPlaybackEssentials", () => {
	test("loads media first, then title and progress in parallel without waiting on background sections", async () => {
		const media = deferred<PlaybackMediaFileResponse>();
		const metadata = deferred<PlaybackTitleMetadata>();
		const progress = deferred<PlaybackProgressAggregate>();
		const calls: string[] = [];
		const source: PlaybackEssentialsSource = {
			getMediaFile: (mediaFileId) => {
				calls.push(`media:${mediaFileId}`);
				return media.promise;
			},
			getTitleMetadata: (metadataId) => {
				calls.push(`title:${metadataId}`);
				return metadata.promise;
			},
			getPlaybackProgress: (metadataId) => {
				calls.push(`progress:${metadataId}`);
				return progress.promise;
			},
		};
		let resolved: PlaybackEssentials | undefined;
		const loading = loadPlaybackEssentials(source, "file-1").then((value) => {
			resolved = value;
		});

		expect(calls).toEqual(["media:file-1"]);
		media.resolve(mediaFile({ metadataId: "meta-1", duration: 120 }));
		await Promise.resolve();
		await Promise.resolve();

		expect(calls).toEqual(["media:file-1", "title:meta-1", "progress:meta-1"]);
		expect(resolved).toBeUndefined();

		const saved = progressItem({ mediaFileId: "file-1", position: 30, duration: 120 });
		metadata.resolve({ title: "Film" });
		progress.resolve({ progress: saved, fileProgress: {} });
		await loading;

		expect(resolved?.title).toBe("Film");
		expect(resolved?.mediaFile).toEqual({
			id: "file-1",
			metadataId: "meta-1",
			episodeId: null,
			duration: 120,
			audioStreams: [audioStream()],
		});
		expect(resolved?.progress).toBe(saved);
	});

	test("rejects when an essential resource fails instead of substituting defaults", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.reject(new Error("media unavailable")),
			getTitleMetadata: () => Promise.reject(new Error("must not be called")),
			getPlaybackProgress: () => Promise.reject(new Error("must not be called")),
		};

		await expect(loadPlaybackEssentials(source, "file-1")).rejects.toThrow("media unavailable");
	});
});

interface BackgroundSourceOverrides {
	getEpisode?: PlaybackBackgroundSource["getEpisode"];
	listMarkers?: PlaybackBackgroundSource["listMarkers"];
	listChapters?: PlaybackBackgroundSource["listChapters"];
	listSubtitles?: PlaybackBackgroundSource["listSubtitles"];
	getUpNext?: PlaybackBackgroundSource["getUpNext"];
	getPreferences?: PlaybackBackgroundSource["getPreferences"];
}

function backgroundSource(overrides: BackgroundSourceOverrides = {}): PlaybackBackgroundSource {
	return {
		getEpisode: () => Promise.resolve({ episodeNumber: 1, title: "Pilot" }),
		listMarkers: () => Promise.resolve([marker()]),
		listChapters: () => Promise.resolve([chapter()]),
		listSubtitles: () => Promise.resolve({ data: [subtitle()] }),
		getUpNext: () => Promise.resolve({ data: [upNextEntry("episode-1", "file-1", "resume"), upNextEntry("episode-2", "file-2")] }),
		getPreferences: () => Promise.resolve({ subtitleDelayMs: 250 }),
		...overrides,
	};
}

describe("loadPlaybackBackground", () => {
	test("applies each section independently as soon as it resolves", async () => {
		const markers = deferred<MediaMarker[]>();
		const chapters = deferred<MediaChapter[]>();
		const subtitles = deferred<Subtitle[]>();
		const episode = deferred<{ episodeNumber: number; title: string | null }>();
		const upNext = deferred<UpNextResponse>();
		const preferences = deferred<{ subtitleDelayMs: number }>();
		const source: PlaybackBackgroundSource = {
			getEpisode: () => episode.promise,
			listMarkers: () => markers.promise,
			listChapters: () => chapters.promise,
			listSubtitles: () => subtitles.promise.then((data) => ({ data })),
			getUpNext: () => upNext.promise,
			getPreferences: () => preferences.promise,
		};
		const applied: {
			episode?: ReturnType<typeof toPlaybackEpisode>;
			markers?: MediaMarker[];
			chapters?: MediaChapter[];
			subtitles?: Subtitle[];
			nextEpisode?: PlaybackNextEpisode | null;
			subtitleDelayMs?: number;
		} = {};
		const markerApplied = deferred<void>();
		const apply: PlaybackBackgroundApply = {
			episode: (value) => {
				applied.episode = value;
			},
			markers: (value) => {
				applied.markers = value;
				markerApplied.resolve();
			},
			chapters: (value) => {
				applied.chapters = value;
			},
			subtitles: (value) => {
				applied.subtitles = value;
			},
			nextEpisode: (value) => {
				applied.nextEpisode = value;
			},
			subtitleDelayMs: (value) => {
				applied.subtitleDelayMs = value;
			},
		};

		const loading = loadPlaybackBackground(
			source,
			{ mediaFile: mediaResource({ episodeId: "episode-1" }), isCancelled: () => false },
			apply,
		);
		const markerFixture = [marker()];
		markers.resolve(markerFixture);
		await markerApplied.promise;

		expect(applied.markers).toEqual(markerFixture);
		expect(applied.chapters).toBeUndefined();
		expect(applied.subtitles).toBeUndefined();
		expect(applied.episode).toBeUndefined();
		expect(applied.nextEpisode).toBeUndefined();
		expect(applied.subtitleDelayMs).toBeUndefined();

		const chapterFixture = [chapter()];
		const subtitleFixture = [subtitle()];
		const upNextFixture: UpNextResponse = {
			data: [upNextEntry("episode-1", "file-1", "resume"), upNextEntry("episode-2", "file-2")],
		};
		chapters.resolve(chapterFixture);
		subtitles.resolve(subtitleFixture);
		episode.resolve({ episodeNumber: 1, title: "Pilot" });
		upNext.resolve(upNextFixture);
		preferences.resolve({ subtitleDelayMs: 250 });
		await loading;

		expect(applied.chapters).toEqual(chapterFixture);
		expect(applied.subtitles).toEqual(subtitleFixture);
		expect(applied.episode).toEqual({ episodeNumber: 1, title: "Pilot" });
		expect(applied.nextEpisode).toEqual({ mediaFileId: "file-2", episodeId: "episode-2" });
		expect(applied.subtitleDelayMs).toBe(250);
	});

	test("a failed section leaves its default in place while the other sections still apply", async () => {
		const applied: {
			episode?: ReturnType<typeof toPlaybackEpisode>;
			markers?: MediaMarker[];
			chapters?: MediaChapter[];
			subtitles?: Subtitle[];
			nextEpisode?: PlaybackNextEpisode | null;
			subtitleDelayMs?: number;
		} = {};
		const apply: PlaybackBackgroundApply = {
			episode: (value) => {
				applied.episode = value;
			},
			markers: (value) => {
				applied.markers = value;
			},
			chapters: (value) => {
				applied.chapters = value;
			},
			subtitles: (value) => {
				applied.subtitles = value;
			},
			nextEpisode: (value) => {
				applied.nextEpisode = value;
			},
			subtitleDelayMs: (value) => {
				applied.subtitleDelayMs = value;
			},
		};
		const source = backgroundSource({
			listMarkers: () => Promise.reject(new Error("markers down")),
			getPreferences: () => Promise.reject(new Error("preferences down")),
		});

		await expect(
			loadPlaybackBackground(source, { mediaFile: mediaResource({ episodeId: "episode-1" }), isCancelled: () => false }, apply),
		).resolves.toBeUndefined();

		expect(applied.markers).toBeUndefined();
		expect(applied.subtitleDelayMs).toBeUndefined();
		expect(applied.chapters).toEqual([chapter()]);
		expect(applied.subtitles).toEqual([subtitle()]);
		expect(applied.episode).toEqual({ episodeNumber: 1, title: "Pilot" });
		expect(applied.nextEpisode).toEqual({ mediaFileId: "file-2", episodeId: "episode-2" });
	});

	test("movies skip episode and up-next reads", async () => {
		const calls: string[] = [];
		const apply: PlaybackBackgroundApply = {
			episode: noop,
			markers: noop,
			chapters: noop,
			subtitles: noop,
			nextEpisode: noop,
			subtitleDelayMs: noop,
		};
		const source = backgroundSource({
			getEpisode: () => {
				calls.push("episode");
				return Promise.resolve({ episodeNumber: 1, title: "Pilot" });
			},
			getUpNext: () => {
				calls.push("upNext");
				return Promise.resolve({ data: [] });
			},
		});

		await loadPlaybackBackground(source, { mediaFile: mediaResource({ episodeId: null }), isCancelled: () => false }, apply);

		expect(calls).toEqual([]);
	});

	test("a cancelled background load drops late answers and applies nothing", async () => {
		let cancelled = false;
		const markers = deferred<MediaMarker[]>();
		const source = backgroundSource({
			listMarkers: () => markers.promise,
		});
		const values: MediaMarker[][] = [];
		const apply: PlaybackBackgroundApply = {
			episode: noop,
			markers: (value) => {
				values.push(value);
			},
			chapters: noop,
			subtitles: noop,
			nextEpisode: noop,
			subtitleDelayMs: noop,
		};

		const loading = loadPlaybackBackground(source, { mediaFile: mediaResource(), isCancelled: () => cancelled }, apply);
		cancelled = true;
		markers.resolve([marker()]);
		await loading;

		expect(values).toEqual([]);
	});

	test("an already-cancelled load issues no requests", async () => {
		const calls: string[] = [];
		const source = backgroundSource({
			listMarkers: () => {
				calls.push("markers");
				return Promise.resolve([]);
			},
			listChapters: () => {
				calls.push("chapters");
				return Promise.resolve([]);
			},
		});
		const apply: PlaybackBackgroundApply = {
			episode: noop,
			markers: noop,
			chapters: noop,
			subtitles: noop,
			nextEpisode: noop,
			subtitleDelayMs: noop,
		};

		await loadPlaybackBackground(source, { mediaFile: mediaResource(), isCancelled: () => true }, apply);

		expect(calls).toEqual([]);
	});
});
