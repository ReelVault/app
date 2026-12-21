import { describe, expect, test } from "bun:test";

import type { EpisodeSummary, MediaChapter, MediaMarker, PlaybackProgressItem, Subtitle } from "@reelvault/sdk/common";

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
	playbackProgressQuery,
	type PlaybackTitleMetadata,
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

function neighborEntry(episodeId: string, mediaFileId: string | null, overrides: Partial<EpisodeSummary> = {}): EpisodeSummary {
	return {
		episodeId,
		mediaFileId,
		title: episodeId,
		seasonNumber: 1,
		episodeNumber: 1,
		available: mediaFileId !== null,
		resumePositionSeconds: null,
		...overrides,
	};
}

describe("1.7 playback resource queries", () => {
	test("ask for the media streams, minimal title field, file progress, episode context and subtitle filter", () => {
		expect(mediaStreamsQuery()).toEqual({ fields: "id,metadataId,episodeId,duration", include: ["streams"] });
		expect(playbackTitleQuery()).toEqual({ fields: "title" });
		expect(playbackProgressQuery("meta-1")).toEqual({ metadataId: "meta-1", include: ["fileProgress"] });
		expect(episodeDetailsQuery()).toEqual({ fields: "id,seasonId,episodeNumber,title" });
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
	test("uses a present server resume position verbatim", () => {
		expect(resumeTargetFor(42)).toBe(42);
		expect(resumeTargetFor(84)).toBe(84);
		expect(resumeTargetFor(7)).toBe(7);
		expect(resumeTargetFor(0)).toBe(0);
	});

	test("maps a null server resume to the beginning", () => {
		expect(resumeTargetFor(null)).toBe(0);
	});

	test("treats an absent server resume as not resolved and starts from the beginning, without deriving a position from progress", () => {
		// 1.7 contract (D-14): the server always resolves `resumePositionSeconds`
		// (number, or null = start over) for progress items and suggestions.
		// An absent field is unresolved, never a cue to re-derive the old local
		// near-end/resume rule from raw progress.
		expect(resumeTargetFor(undefined)).toBe(0);
	});

	test("subtracts the viewer's resume-rewind preference from a positive server resume", () => {
		expect(resumeTargetFor(42, 10)).toBe(32);
		expect(resumeTargetFor(42, 0)).toBe(42);
	});

	test("never rewinds below the beginning", () => {
		expect(resumeTargetFor(5, 10)).toBe(0);
		expect(resumeTargetFor(0, 10)).toBe(0);
	});

	test("keeps null and absent server resumes at the beginning under any rewind", () => {
		expect(resumeTargetFor(null, 10)).toBe(0);
		expect(resumeTargetFor(undefined, 10)).toBe(0);
	});

	test("treats an absent rewind preference as the shipped default of zero seconds", () => {
		expect(resumeTargetFor(42, undefined)).toBe(42);
		expect(resumeTargetFor(42)).toBe(42);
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
	test("resolves the server neighbor when the current episode is outside the up-next window", () => {
		// Regression (RQ-022): the capped resume/first-unwatched window may not
		// contain the playing episode at all; the neighbor read still names the
		// exact episode after it, never the window's first (resume) entry.
		expect(selectNextEpisode({ next: neighborEntry("episode-11", "file-11", { seasonNumber: 2, episodeNumber: 3 }) })).toEqual({
			mediaFileId: "file-11",
			episodeId: "episode-11",
		});
	});

	test("takes the neighbor as ordered by the server across a season boundary, without local sorting", () => {
		const next = neighborEntry("episode-s2e1", "file-s2e1", { seasonNumber: 2, episodeNumber: 1 });
		expect(selectNextEpisode({ next })).toEqual({ mediaFileId: "file-s2e1", episodeId: "episode-s2e1" });
	});

	test("returns null when the server has no next episode", () => {
		expect(selectNextEpisode({ next: null })).toBeNull();
	});

	test("returns null when the next neighbor has no media file instead of skipping ahead locally", () => {
		expect(selectNextEpisode({ next: neighborEntry("episode-3", null) })).toBeNull();
	});
});

describe("toPlaybackEpisode", () => {
	test("keeps only the fields the player header renders", () => {
		expect(toPlaybackEpisode({ episodeNumber: 3, title: "Pilot" })).toEqual({ episodeNumber: 3, title: "Pilot" });
		expect(toPlaybackEpisode({ episodeNumber: 4, title: null })).toEqual({ episodeNumber: 4, title: null });
	});
});

describe("loadPlaybackEssentials", () => {
	test("loads media first, then progress without waiting on the title or background sections", async () => {
		const media = deferred<PlaybackMediaFileResponse>();
		const progress = deferred<PlaybackProgressAggregate>();
		const calls: string[] = [];
		const source: PlaybackEssentialsSource = {
			getMediaFile: (mediaFileId) => {
				calls.push(`media:${mediaFileId}`);
				return media.promise;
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

		expect(calls).toEqual(["media:file-1", "progress:meta-1"]);
		expect(resolved).toBeUndefined();

		const saved = progressItem({ mediaFileId: "file-1", position: 30, duration: 120 });
		progress.resolve({ progress: saved, fileProgress: {} });
		await loading;

		expect(resolved?.mediaFile).toEqual({
			id: "file-1",
			metadataId: "meta-1",
			episodeId: null,
			duration: 120,
			audioStreams: [audioStream()],
		});
		expect(resolved?.progress).toBe(saved);
		// No server resume field on this aggregate: absent means not resolved, so
		// playback starts from the beginning instead of resuming at the saved
		// mid-progress position via a local rule.
		expect(resolved?.resumePositionSeconds).toBe(0);
	});

	test("does not resume from local progress when the server resume field is absent, mid-progress or near-end", async () => {
		const sourceFor = (position: number): PlaybackEssentialsSource => ({
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-1", position, duration: 120 }),
					fileProgress: {
						"file-1": { status: "in_progress", progress: progressItem({ position, duration: 120 }) },
					},
				}),
		});

		// Mid-progress: the legacy local rule would have resumed at 42.
		expect((await loadPlaybackEssentials(sourceFor(42), "file-1")).resumePositionSeconds).toBe(0);
		// Just outside the old five-second tail: the legacy rule would have resumed at 114.
		expect((await loadPlaybackEssentials(sourceFor(114), "file-1")).resumePositionSeconds).toBe(0);
		// Inside the old tail: 0 either way, but still never a locally derived seek.
		expect((await loadPlaybackEssentials(sourceFor(115), "file-1")).resumePositionSeconds).toBe(0);
	});

	test("maps the opened file's server resume ahead of the title-level value for a movie", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-1", position: 10, duration: 120 }),
					resumePositionSeconds: 99,
					fileProgress: {
						"file-1": { status: "in_progress", progress: progressItem({ position: 10, duration: 120 }), resumePositionSeconds: 33 },
					},
				}),
		};

		const loaded = await loadPlaybackEssentials(source, "file-1");

		expect(loaded.resumePositionSeconds).toBe(33);
	});

	test("uses the title-level server resume for a movie without a per-file resume, and null as the beginning", async () => {
		const withTitleResume = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: progressItem({ mediaFileId: "file-1", position: 10, duration: 120 }),
						resumePositionSeconds: 77,
						fileProgress: {},
					}),
			},
			"file-1",
		);
		expect(withTitleResume.resumePositionSeconds).toBe(77);

		const withNullResume = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: progressItem({ mediaFileId: "file-1", position: 42, duration: 120 }),
						resumePositionSeconds: null,
						fileProgress: {},
					}),
			},
			"file-1",
		);
		expect(withNullResume.resumePositionSeconds).toBe(0);
	});

	test("does not borrow the title-level resume for an episode file", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", episodeId: "episode-1", duration: 120 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-other", position: 42, duration: 300 }),
					resumePositionSeconds: 77,
					fileProgress: {
						"file-1": { status: "unwatched", progress: null, resumePositionSeconds: null },
					},
				}),
		};

		const loaded = await loadPlaybackEssentials(source, "file-1");

		expect(loaded.resumePositionSeconds).toBe(0);

		// Even with the per-file field absent, an episode file must not take the title value.
		const withoutFileResume = await loadPlaybackEssentials(
			{
				...source,
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: progressItem({ mediaFileId: "file-other", position: 42, duration: 300 }),
						resumePositionSeconds: 77,
						fileProgress: { "file-1": { status: "unwatched", progress: null } },
					}),
			},
			"file-1",
		);
		expect(withoutFileResume.resumePositionSeconds).toBe(0);
	});

	test("refuses a per-file resume saved against a different runtime (3600s saved vs 1800s opened)", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 1800 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-1", position: 900, duration: 3600 }),
					resumePositionSeconds: 900,
					fileProgress: {
						"file-1": {
							status: "in_progress",
							progress: progressItem({ position: 900, duration: 3600 }),
							resumePositionSeconds: 900,
						},
					},
				}),
			getResumeRewindSeconds: () => Promise.resolve(10),
		};

		const loaded = await loadPlaybackEssentials(source, "file-1");

		// Incompatible saved duration: start over (rewind of 0 stays 0), never seek to a stale-runtime position.
		expect(loaded.resumePositionSeconds).toBe(0);
	});

	test("accepts a per-file resume whose saved duration fits within 2s, rewind applied after the guard", async () => {
		const sourceFor = (savedDuration: number): PlaybackEssentialsSource => ({
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 1800 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-1", position: 900, duration: savedDuration }),
					fileProgress: {
						"file-1": {
							status: "in_progress",
							progress: progressItem({ position: 900, duration: savedDuration }),
							resumePositionSeconds: 900,
						},
					},
				}),
			getResumeRewindSeconds: () => Promise.resolve(10),
		});

		// Exactly 2s apart still fits (shared progressDurationFits boundary); rewind applies to the valid value.
		expect((await loadPlaybackEssentials(sourceFor(1802), "file-1")).resumePositionSeconds).toBe(890);
		// 3s apart does not fit.
		expect((await loadPlaybackEssentials(sourceFor(1803), "file-1")).resumePositionSeconds).toBe(0);
	});

	test("unknown saved or opened durations cannot rule a resume out (progressDurationFits semantics)", async () => {
		const unknownSaved = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 1800 })),
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: null,
						fileProgress: {
							"file-1": { status: "in_progress", progress: null, resumePositionSeconds: 900 },
						},
					}),
			},
			"file-1",
		);
		expect(unknownSaved.resumePositionSeconds).toBe(900);

		const unknownOpened = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: null })),
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: progressItem({ mediaFileId: "file-1", position: 900, duration: 3600 }),
						fileProgress: {
							"file-1": {
								status: "in_progress",
								progress: progressItem({ position: 900, duration: 3600 }),
								resumePositionSeconds: 900,
							},
						},
					}),
			},
			"file-1",
		);
		expect(unknownOpened.resumePositionSeconds).toBe(900);
	});

	test("guards the title-level movie resume with the title progress duration, without borrowing across episodes", async () => {
		const incompatible = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 1800 })),
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: progressItem({ mediaFileId: "file-1", position: 900, duration: 3600 }),
						resumePositionSeconds: 900,
						fileProgress: {},
					}),
			},
			"file-1",
		);
		expect(incompatible.resumePositionSeconds).toBe(0);

		const fits = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 1800 })),
				getPlaybackProgress: () =>
					Promise.resolve({
						progress: progressItem({ mediaFileId: "file-1", position: 900, duration: 1799 }),
						resumePositionSeconds: 900,
						fileProgress: {},
					}),
			},
			"file-1",
		);
		expect(fits.resumePositionSeconds).toBe(900);
	});

	test("applies the profile resume-rewind preference to the opened file's server resume", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-1", position: 40, duration: 120 }),
					fileProgress: {
						"file-1": { status: "in_progress", progress: progressItem({ position: 40, duration: 120 }), resumePositionSeconds: 33 },
					},
				}),
			getResumeRewindSeconds: () => Promise.resolve(10),
		};

		const loaded = await loadPlaybackEssentials(source, "file-1");

		expect(loaded.resumePositionSeconds).toBe(23);
	});

	test("starts at the server resume when the rewind preference cannot be read", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
			getPlaybackProgress: () =>
				Promise.resolve({
					progress: progressItem({ mediaFileId: "file-1", position: 40, duration: 120 }),
					fileProgress: {
						"file-1": { status: "in_progress", progress: progressItem({ position: 40, duration: 120 }), resumePositionSeconds: 33 },
					},
				}),
			getResumeRewindSeconds: () => Promise.reject(new Error("preferences unavailable")),
		};

		const loaded = await loadPlaybackEssentials(source, "file-1");

		expect(loaded.resumePositionSeconds).toBe(33);
	});

	test("rejects when an essential resource fails instead of substituting defaults", async () => {
		const source: PlaybackEssentialsSource = {
			getMediaFile: () => Promise.reject(new Error("media unavailable")),
			getPlaybackProgress: () => Promise.reject(new Error("must not be called")),
		};

		await expect(loadPlaybackEssentials(source, "file-1")).rejects.toThrow("media unavailable");
	});
});

interface BackgroundSourceOverrides {
	getTitleMetadata?: PlaybackBackgroundSource["getTitleMetadata"];
	getEpisode?: PlaybackBackgroundSource["getEpisode"];
	listMarkers?: PlaybackBackgroundSource["listMarkers"];
	listChapters?: PlaybackBackgroundSource["listChapters"];
	listSubtitles?: PlaybackBackgroundSource["listSubtitles"];
	getNeighbors?: PlaybackBackgroundSource["getNeighbors"];
	getPreferences?: PlaybackBackgroundSource["getPreferences"];
}

function backgroundSource(overrides: BackgroundSourceOverrides = {}): PlaybackBackgroundSource {
	return {
		getTitleMetadata: () => Promise.resolve({ title: "Film" }),
		getEpisode: () => Promise.resolve({ episodeNumber: 1, title: "Pilot" }),
		listMarkers: () => Promise.resolve([marker()]),
		listChapters: () => Promise.resolve([chapter()]),
		listSubtitles: () => Promise.resolve({ data: [subtitle()] }),
		getNeighbors: () => Promise.resolve({ next: neighborEntry("episode-2", "file-2") }),
		getPreferences: () => Promise.resolve({ subtitleDelayMs: 250 }),
		...overrides,
	};
}

describe("loadPlaybackBackground", () => {
	test("applies each section independently as soon as it resolves", async () => {
		const title = deferred<PlaybackTitleMetadata>();
		const markers = deferred<MediaMarker[]>();
		const chapters = deferred<MediaChapter[]>();
		const subtitles = deferred<Subtitle[]>();
		const episode = deferred<{ episodeNumber: number; title: string | null }>();
		const neighbors = deferred<{ next: EpisodeSummary | null }>();
		const preferences = deferred<{ subtitleDelayMs: number }>();
		const source: PlaybackBackgroundSource = {
			getTitleMetadata: () => title.promise,
			getEpisode: () => episode.promise,
			listMarkers: () => markers.promise,
			listChapters: () => chapters.promise,
			listSubtitles: () => subtitles.promise.then((data) => ({ data })),
			getNeighbors: () => neighbors.promise,
			getPreferences: () => preferences.promise,
		};
		const applied: {
			title?: string;
			episode?: ReturnType<typeof toPlaybackEpisode>;
			markers?: MediaMarker[];
			chapters?: MediaChapter[];
			subtitles?: Subtitle[];
			nextEpisode?: PlaybackNextEpisode | null;
			subtitleDelayMs?: number;
		} = {};
		const markerApplied = deferred<void>();
		const apply: PlaybackBackgroundApply = {
			title: (value) => {
				applied.title = value;
			},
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
			{ mediaFile: mediaResource({ episodeId: "episode-1" }), isCancelled: () => false, includeEpisode: true, includeTitle: true },
			apply,
		);
		const markerFixture = [marker()];
		markers.resolve(markerFixture);
		await markerApplied.promise;

		expect(applied.markers).toEqual(markerFixture);
		expect(applied.title).toBeUndefined();
		expect(applied.chapters).toBeUndefined();
		expect(applied.subtitles).toBeUndefined();
		expect(applied.episode).toBeUndefined();
		expect(applied.nextEpisode).toBeUndefined();
		expect(applied.subtitleDelayMs).toBeUndefined();

		const chapterFixture = [chapter()];
		const subtitleFixture = [subtitle()];
		title.resolve({ title: "Film" });
		chapters.resolve(chapterFixture);
		subtitles.resolve(subtitleFixture);
		episode.resolve({ episodeNumber: 1, title: "Pilot" });
		neighbors.resolve({ next: neighborEntry("episode-2", "file-2") });
		preferences.resolve({ subtitleDelayMs: 250 });
		await loading;

		expect(applied.title).toBe("Film");
		expect(applied.chapters).toEqual(chapterFixture);
		expect(applied.subtitles).toEqual(subtitleFixture);
		expect(applied.episode).toEqual({ episodeNumber: 1, title: "Pilot" });
		expect(applied.nextEpisode).toEqual({ mediaFileId: "file-2", episodeId: "episode-2" });
		expect(applied.subtitleDelayMs).toBe(250);
	});

	test("a failed section leaves its default in place while the other sections still apply", async () => {
		const applied: {
			title?: string;
			episode?: ReturnType<typeof toPlaybackEpisode>;
			markers?: MediaMarker[];
			chapters?: MediaChapter[];
			subtitles?: Subtitle[];
			nextEpisode?: PlaybackNextEpisode | null;
			subtitleDelayMs?: number;
		} = {};
		const apply: PlaybackBackgroundApply = {
			title: (value) => {
				applied.title = value;
			},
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
			getTitleMetadata: () => Promise.reject(new Error("title down")),
			listMarkers: () => Promise.reject(new Error("markers down")),
			getPreferences: () => Promise.reject(new Error("preferences down")),
		});

		await expect(
			loadPlaybackBackground(
				source,
				{ mediaFile: mediaResource({ episodeId: "episode-1" }), isCancelled: () => false, includeEpisode: true, includeTitle: true },
				apply,
			),
		).resolves.toBeUndefined();

		expect(applied.title).toBeUndefined();
		expect(applied.markers).toBeUndefined();
		expect(applied.subtitleDelayMs).toBeUndefined();
		expect(applied.chapters).toEqual([chapter()]);
		expect(applied.subtitles).toEqual([subtitle()]);
		expect(applied.episode).toEqual({ episodeNumber: 1, title: "Pilot" });
		expect(applied.nextEpisode).toEqual({ mediaFileId: "file-2", episodeId: "episode-2" });
	});

	test("a failing title read still starts playback with the essentials already loaded", async () => {
		const essentials = await loadPlaybackEssentials(
			{
				getMediaFile: () => Promise.resolve(mediaFile({ metadataId: "meta-1", duration: 120 })),
				getPlaybackProgress: () => Promise.resolve({ progress: progressItem({ mediaFileId: "file-1" }), fileProgress: {} }),
			},
			"file-1",
		);
		const applied: { title?: string; markers?: MediaMarker[] } = {};

		await expect(
			loadPlaybackBackground(
				backgroundSource({ getTitleMetadata: () => Promise.reject(new Error("title unavailable")) }),
				{ mediaFile: essentials.mediaFile, isCancelled: () => false, includeEpisode: true, includeTitle: true },
				{
					title: (value) => {
						applied.title = value;
					},
					episode: noop,
					markers: (value) => {
						applied.markers = value;
					},
					chapters: noop,
					subtitles: noop,
					nextEpisode: noop,
					subtitleDelayMs: noop,
				},
			),
		).resolves.toBeUndefined();

		expect(essentials.mediaFile.id).toBe("file-1");
		expect(applied.title).toBeUndefined();
		expect(applied.markers).toEqual([marker()]);
	});

	test("a failed neighbors read leaves next unset instead of substituting another episode", async () => {
		const applied: { nextEpisode?: PlaybackNextEpisode | null } = {};
		const apply: PlaybackBackgroundApply = {
			title: noop,
			episode: noop,
			markers: noop,
			chapters: noop,
			subtitles: noop,
			nextEpisode: (value) => {
				applied.nextEpisode = value;
			},
			subtitleDelayMs: noop,
		};
		const source = backgroundSource({
			getNeighbors: () => Promise.reject(new Error("neighbors down")),
		});

		await expect(
			loadPlaybackBackground(
				source,
				{ mediaFile: mediaResource({ episodeId: "episode-10" }), isCancelled: () => false, includeEpisode: true, includeTitle: true },
				apply,
			),
		).resolves.toBeUndefined();

		expect(applied.nextEpisode).toBeUndefined();
	});

	test("movies skip episode and neighbors reads", async () => {
		const calls: string[] = [];
		const apply: PlaybackBackgroundApply = {
			title: noop,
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
			getNeighbors: () => {
				calls.push("neighbors");
				return Promise.resolve({ next: null });
			},
		});

		await loadPlaybackBackground(
			source,
			{ mediaFile: mediaResource({ episodeId: null }), isCancelled: () => false, includeEpisode: true, includeTitle: true },
			apply,
		);

		expect(calls).toEqual([]);
	});

	test("surfaces that never render episode context do not fetch the episode, but still fetch neighbors", async () => {
		const calls: string[] = [];
		const applied: { episode?: ReturnType<typeof toPlaybackEpisode>; nextEpisode?: PlaybackNextEpisode | null } = {};
		const source = backgroundSource({
			getEpisode: () => {
				calls.push("episode");
				return Promise.resolve({ episodeNumber: 1, title: "Pilot" });
			},
			getNeighbors: () => {
				calls.push("neighbors");
				return Promise.resolve({ next: neighborEntry("episode-2", "file-2") });
			},
		});

		await loadPlaybackBackground(
			source,
			{ mediaFile: mediaResource({ episodeId: "episode-1" }), isCancelled: () => false, includeEpisode: false, includeTitle: true },
			{
				title: noop,
				episode: (value) => {
					applied.episode = value;
				},
				markers: noop,
				chapters: noop,
				subtitles: noop,
				nextEpisode: (value) => {
					applied.nextEpisode = value;
				},
				subtitleDelayMs: noop,
			},
		);

		expect(calls).toEqual(["neighbors"]);
		expect(applied.episode).toBeUndefined();
		expect(applied.nextEpisode).toEqual({ mediaFileId: "file-2", episodeId: "episode-2" });
	});

	test("surfaces that never render the title do not fetch title metadata, but still fetch the other sections", async () => {
		const calls: string[] = [];
		const applied: { title?: string; markers?: MediaMarker[] } = {};
		const source = backgroundSource({
			getTitleMetadata: () => {
				calls.push("title");
				return Promise.resolve({ title: "Film" });
			},
			listMarkers: () => {
				calls.push("markers");
				return Promise.resolve([marker()]);
			},
		});

		await loadPlaybackBackground(
			source,
			{ mediaFile: mediaResource({ episodeId: "episode-1" }), isCancelled: () => false, includeEpisode: false, includeTitle: false },
			{
				title: (value) => {
					applied.title = value;
				},
				episode: noop,
				markers: (value) => {
					applied.markers = value;
				},
				chapters: noop,
				subtitles: noop,
				nextEpisode: noop,
				subtitleDelayMs: noop,
			},
		);

		expect(calls).toEqual(["markers"]);
		expect(applied.title).toBeUndefined();
		expect(applied.markers).toEqual([marker()]);
	});

	test("a cancelled background load drops late answers and applies nothing", async () => {
		let cancelled = false;
		const markers = deferred<MediaMarker[]>();
		const source = backgroundSource({
			listMarkers: () => markers.promise,
		});
		const values: MediaMarker[][] = [];
		const apply: PlaybackBackgroundApply = {
			title: noop,
			episode: noop,
			markers: (value) => {
				values.push(value);
			},
			chapters: noop,
			subtitles: noop,
			nextEpisode: noop,
			subtitleDelayMs: noop,
		};

		const loading = loadPlaybackBackground(
			source,
			{ mediaFile: mediaResource(), isCancelled: () => cancelled, includeEpisode: true, includeTitle: true },
			apply,
		);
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
			title: noop,
			episode: noop,
			markers: noop,
			chapters: noop,
			subtitles: noop,
			nextEpisode: noop,
			subtitleDelayMs: noop,
		};

		await loadPlaybackBackground(
			source,
			{ mediaFile: mediaResource(), isCancelled: () => true, includeEpisode: true, includeTitle: true },
			apply,
		);

		expect(calls).toEqual([]);
	});
});
