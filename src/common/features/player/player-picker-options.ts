import { t } from "@/common/i18n/messages";
import { noop } from "@/common/lib/noop";

import { textSubtitles } from "./player-logic";
import type { usePlaybackSession } from "./use-playback-session";

type PlaybackController = ReturnType<typeof usePlaybackSession>;

export interface PickerOption {
	key: string;
	label: string;
	selected: boolean;
	disabled?: boolean;
	/** Applies the choice; the screen decides what happens after. */
	onSelect: () => void;
}

export function selectedOptionIndex(options: readonly PickerOption[]): number | undefined {
	const index = options.findIndex((option) => option.selected);
	return index >= 0 ? index : undefined;
}

export function audioPickerOptions(playback: PlaybackController, onDone: () => void): PickerOption[] {
	return (playback.mediaFile?.audioStreams ?? []).map((stream, listIndex) => {
		const baseLabel = stream.title ?? stream.language ?? t().playerAudioTrackNo(listIndex + 1);
		return {
			key: String(stream.index),
			label: stream.isVisualImpaired ? `${baseLabel} • AD` : baseLabel,
			selected: playback.session?.audioStreamIndex === stream.index,
			onSelect: () => {
				if (typeof stream.index === "number") playback.changeAudioStream(stream.index);
				onDone();
			},
		};
	});
}

export const SUBTITLE_RETRY_OPTION_KEY = "__retry_subtitles";
export const SUBTITLE_NONE_OPTION_KEY = "__no_subtitles";

export function subtitlePickerOptions(playback: PlaybackController, onDone: () => void): PickerOption[] {
	const trackOptions = textSubtitles(playback.subtitles).map((track) => {
		const tags = [
			track.isForced ? t().playerForcedTag() : null,
			track.isHearingImpaired ? "SDH" : null,
			track.machineTranslated ? "MT" : null,
		];
		const parts = [track.language, track.label, ...tags].filter((part) => part !== null);
		return {
			key: track.id,
			label: [...new Set(parts)].join(" • "),
			selected: playback.activeSubtitleId === track.id,
			onSelect: () => {
				playback.changeSubtitle(track.id);
				onDone();
			},
		};
	});
	const retryOption: PickerOption[] = playback.subtitlesLoadFailed
		? [
				{
					key: SUBTITLE_RETRY_OPTION_KEY,
					label: t().retryButton(),
					selected: false,
					onSelect: () => {
						playback.retrySubtitles();
						onDone();
					},
				},
			]
		: [];
	const noSubtitlesOption: PickerOption[] =
		!playback.subtitlesLoadFailed && trackOptions.length === 0
			? [
					{
						key: SUBTITLE_NONE_OPTION_KEY,
						label: t().playerNoSubtitles(),
						selected: false,
						disabled: true,
						onSelect: noop,
					},
				]
			: [];
	return [
		{
			key: "off",
			label: t().playerSubtitlesOff(),
			selected: playback.activeSubtitleId === null,
			onSelect: () => {
				playback.changeSubtitle(null);
				onDone();
			},
		},
		...trackOptions,
		...noSubtitlesOption,
		...retryOption,
	];
}
