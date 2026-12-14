import { describe, expect, mock, test } from "bun:test";
import type { PickerOption } from "@/common/features/player/player-picker-options";
import { noop } from "@/common/lib/noop";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { selectedOptionIndex, SUBTITLE_RETRY_OPTION_KEY, subtitlePickerOptions } = await import(
	"@/common/features/player/player-picker-options"
);

type PlaybackController = Parameters<typeof subtitlePickerOptions>[0];

function playbackStub(subtitlesLoadFailed: boolean, onRetry: () => void): PlaybackController {
	return {
		view: undefined,
		session: undefined,
		playlistUrl: undefined,
		requestHeaders: {},
		cues: [],
		subtitlesLoadFailed,
		retrySubtitles: onRetry,
		subtitleDelayMs: 0,
		subtitlesVisible: true,
		activeSubtitleId: "sub-1",
		seekTarget: 0,
		streamStartTime: 0,
		error: undefined,
		reportPlayback: noop,
		flushProgress: noop,
		completePlayback: noop,
		changeAudioStream: noop,
		changeSubtitle: noop,
		seekAbsolute: () => Promise.resolve({ reusedBuffer: true, localOffset: 0 }),
		recoverFromDecodeFailure: () => false,
		consumePendingSeekOnLoad: () => null,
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

describe("subtitlePickerOptions", () => {
	test("a failed subtitle load offers a retry that reloads the track", () => {
		let retried = false;
		let done = false;
		const options = subtitlePickerOptions(
			playbackStub(true, () => {
				retried = true;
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
		const options = subtitlePickerOptions(playbackStub(false, noop), noop);
		expect(options.some((candidate) => candidate.key === SUBTITLE_RETRY_OPTION_KEY)).toBe(false);
	});
});
