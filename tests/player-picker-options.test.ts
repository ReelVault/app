import { describe, expect, mock, test } from "bun:test";

import type { PlaybackSession, Subtitle } from "@reelvault/sdk/common";

import type { PlaybackMediaResource } from "@/common/features/player/playback-resources";
import type { PickerOption } from "@/common/features/player/player-picker-options";
import { noop } from "@/common/lib/noop";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { audioPickerOptions, selectedOptionIndex, SUBTITLE_NONE_OPTION_KEY, SUBTITLE_RETRY_OPTION_KEY, subtitlePickerOptions } =
	await import("@/common/features/player/player-picker-options");
const { t } = await import("@/common/i18n/messages");

type PlaybackController = Parameters<typeof subtitlePickerOptions>[0];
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

function session(overrides: Partial<PlaybackSession> = {}): PlaybackSession {
	return {
		operationId: "op-1",
		mode: "direct-stream",
		sessionId: "session-1",
		reasons: { video: { code: "direct" }, audio: { code: "direct" } },
		audioStreamIndex: 0,
		subtitleLanguage: "en",
		subtitlesEnabled: true,
		forcedSubtitlesOnly: false,
		subtitleId: "sub-1",
		subtitleStreamIndex: null,
		subtitleType: "external",
		...overrides,
	};
}

function playbackStub(overrides: Partial<PlaybackController> = {}): PlaybackController {
	return {
		mediaFile: undefined,
		title: undefined,
		episode: undefined,
		markers: [],
		chapters: [],
		subtitles: [],
		nextEpisode: null,
		session: undefined,
		playlistUrl: undefined,
		requestHeaders: {},
		cues: [],
		subtitlesLoadFailed: false,
		retrySubtitles: noop,
		subtitleDelayMs: 0,
		subtitlesVisible: true,
		activeSubtitleId: "sub-1",
		seekTarget: 0,
		streamStartTime: 0,
		error: undefined,
		reportPlayback: noop,
		flushProgress: noop,
		completePlayback: () => Promise.resolve(),
		changeAudioStream: noop,
		changeSubtitle: noop,
		seekAbsolute: () => Promise.resolve({ reusedBuffer: true, localOffset: 0 }),
		recoverFromDecodeFailure: () => false,
		consumePendingSeekOnLoad: () => null,
		syncHeartbeat: noop,
		setPlaybackPaused: noop,
		...overrides,
	};
}

function option(key: string, selected: boolean): PickerOption {
	return { key, label: key, selected, onSelect: noop };
}

describe("selectedOptionIndex", () => {
	test("returns undefined when nothing is selected", () => {
		expect(selectedOptionIndex([])).toBeUndefined();
		expect(selectedOptionIndex([option("a", false), option("b", false)])).toBeUndefined();
	});

	test("points at the selected Off entry", () => {
		expect(selectedOptionIndex([option("off", true), option("sub-1", false)])).toBe(0);
	});

	test("points at the selected track", () => {
		expect(selectedOptionIndex([option("audio-1", false), option("audio-2", false), option("audio-3", true)])).toBe(2);
	});
});

describe("audioPickerOptions", () => {
	test("reads audio streams from the loaded media resource and switches the chosen index", () => {
		let changed: number | undefined;
		let done = false;
		const playback = playbackStub({
			mediaFile: {
				id: "file-1",
				metadataId: "meta-1",
				episodeId: null,
				duration: 120,
				audioStreams: [audioStream({ index: 0, language: "en" }), audioStream({ index: 1, title: "Commentary" })],
			},
			session: session({ audioStreamIndex: 1 }),
			changeAudioStream: (streamIndex) => {
				changed = streamIndex;
			},
		});

		const options = audioPickerOptions(playback, () => {
			done = true;
		});

		expect(options.map((candidate) => candidate.label)).toEqual(["en", "Commentary"]);
		expect(options.map((candidate) => candidate.selected)).toEqual([false, true]);
		options[1]?.onSelect();
		expect(changed).toBe(1);
		expect(done).toBe(true);
	});
});

describe("subtitlePickerOptions", () => {
	test("a failed subtitle load offers a retry that reloads the track", () => {
		let retried = false;
		let done = false;
		const options = subtitlePickerOptions(
			playbackStub({
				subtitlesLoadFailed: true,
				retrySubtitles: () => {
					retried = true;
				},
			}),
			() => {
				done = true;
			},
		);
		const retry = options.find((candidate) => candidate.key === SUBTITLE_RETRY_OPTION_KEY);
		expect(retry).toBeDefined();
		retry?.onSelect();
		expect(retried).toBe(true);
		expect(done).toBe(true);
	});

	test("healthy subtitles offer no retry", () => {
		const options = subtitlePickerOptions(playbackStub(), noop);
		expect(options.some((candidate) => candidate.key === SUBTITLE_RETRY_OPTION_KEY)).toBe(false);
	});

	test("no subtitle tracks shows an explicit, non-selectable no-subtitles row beside Off", () => {
		const options = subtitlePickerOptions(playbackStub({ subtitles: [] }), noop);
		const noSubtitles = options.find((candidate) => candidate.key === SUBTITLE_NONE_OPTION_KEY);

		expect(options.map((candidate) => candidate.key)).toEqual(["off", SUBTITLE_NONE_OPTION_KEY]);
		expect(noSubtitles).toMatchObject({ disabled: true, label: t().playerNoSubtitles(), selected: false });
		expect(options.some((candidate) => candidate.key === SUBTITLE_RETRY_OPTION_KEY)).toBe(false);
	});

	test("a failed subtitle load shows retry instead of the no-subtitles row", () => {
		const options = subtitlePickerOptions(playbackStub({ subtitles: [], subtitlesLoadFailed: true }), noop);
		expect(options.map((candidate) => candidate.key)).toEqual(["off", SUBTITLE_RETRY_OPTION_KEY]);
		expect(options.some((candidate) => candidate.key === SUBTITLE_NONE_OPTION_KEY)).toBe(false);
	});

	test("reads subtitle tracks from the resource slice and marks the active session track", () => {
		let selected: string | null | undefined;
		let done = false;
		const playback = playbackStub({
			subtitles: [
				subtitle({
					id: "sub-1",
					language: "pl",
					label: "Polski",
					isForced: true,
				}),
			],
			session: session({ subtitleId: "sub-1" }),
			subtitlesVisible: true,
			changeSubtitle: (subtitleId) => {
				selected = subtitleId;
			},
		});

		const options = subtitlePickerOptions(playback, () => {
			done = true;
		});
		const track = options.find((candidate) => candidate.key === "sub-1");

		expect(track?.label).toBe(`pl • Polski • ${t().playerForcedTag()}`);
		expect(track?.selected).toBe(true);
		track?.onSelect();
		expect(selected).toBe("sub-1");
		expect(done).toBe(true);
	});

	test("leaves image-based tracks with no text out of the picker", () => {
		const options = subtitlePickerOptions(
			playbackStub({
				subtitles: [
					subtitle({ id: "srt", extractable: true }),
					subtitle({ id: "unknown", extractable: undefined }),
					subtitle({ id: "pgs", format: "pgs", extractable: false }),
				],
				activeSubtitleId: "srt",
			}),
			noop,
		);

		expect(options.map((candidate) => candidate.key)).toEqual(["off", "srt", "unknown"]);
	});

	test("marks the track chosen during playback instead of the session track", () => {
		const playback = playbackStub({
			subtitles: [subtitle({ id: "sub-1" }), subtitle({ id: "sub-2" })],
			session: session({ subtitleId: "sub-1" }),
			subtitlesVisible: true,
			activeSubtitleId: "sub-2",
		});

		const options = subtitlePickerOptions(playback, noop);

		expect(options.map((candidate) => [candidate.key, candidate.selected])).toEqual([
			["off", false],
			["sub-1", false],
			["sub-2", true],
		]);
	});

	test("marks Off when no track is active, even if the session started with one", () => {
		const playback = playbackStub({
			subtitles: [subtitle({ id: "sub-1" })],
			session: session({ subtitleId: "sub-1" }),
			subtitlesVisible: false,
			activeSubtitleId: null,
		});

		const options = subtitlePickerOptions(playback, noop);

		expect(options.map((candidate) => [candidate.key, candidate.selected])).toEqual([
			["off", true],
			["sub-1", false],
		]);
	});
});
