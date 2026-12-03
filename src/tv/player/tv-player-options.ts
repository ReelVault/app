import type { usePlaybackSession } from "@/features/player/use-playback-session";
import { t } from "@/i18n/messages";
import type { TvPlayerPanelOption } from "./tv-player-panel";

export type TvPickerKind = "audio" | "subtitles";

type PlaybackController = ReturnType<typeof usePlaybackSession>;

export interface TvPickerPanel {
	title: string;
	options: TvPlayerPanelOption[];
}

function audioOptions(playback: PlaybackController, onDone: () => void): TvPlayerPanelOption[] {
	return (playback.view?.mediaFile.audioStreams ?? []).map((stream, listIndex) => {
		const baseLabel = stream.title ?? stream.language ?? t().playerAudioTrackNo(listIndex + 1);
		return {
			key: String(stream.index),
			label: stream.isVisualImpaired === true ? `${baseLabel} • AD` : baseLabel,
			selected: playback.session?.audioStreamIndex === stream.index,
			onSelect: () => {
				if (typeof stream.index === "number") playback.changeAudioStream(stream.index);
				onDone();
			},
		};
	});
}

function subtitleOptions(playback: PlaybackController, onDone: () => void): TvPlayerPanelOption[] {
	const trackOptions = (playback.view?.subtitles ?? []).map((track) => {
		const tags = [track.isForced ? "Forced" : null, track.isHearingImpaired ? "SDH" : null, track.machineTranslated === true ? "MT" : null];
		const parts = [track.language, track.label, ...tags].filter((part) => part !== null);
		return {
			key: track.id,
			label: [...new Set(parts)].join(" • "),
			selected: playback.subtitlesVisible && playback.session?.subtitleId === track.id,
			onSelect: () => {
				playback.changeSubtitle(track.id);
				onDone();
			},
		};
	});
	return [
		{
			key: "off",
			label: t().playerSubtitlesOff(),
			selected: !playback.subtitlesVisible,
			onSelect: () => {
				playback.changeSubtitle(null);
				onDone();
			},
		},
		...trackOptions,
	];
}

export function pickerPanelFor(kind: TvPickerKind, playback: PlaybackController, onDone: () => void): TvPickerPanel {
	if (kind === "audio") return { title: t().playerAudio(), options: audioOptions(playback, onDone) };
	return { title: t().playerSubtitles(), options: subtitleOptions(playback, onDone) };
}
