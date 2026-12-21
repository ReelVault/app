import { audioPickerOptions, subtitlePickerOptions } from "@/common/features/player/player-picker-options";
import type { usePlaybackSession } from "@/common/features/player/use-playback-session";
import { t } from "@/common/i18n/messages";

import type { TvPlayerPanelOption } from "./tv-player-panel";

export type TvPickerKind = "audio" | "subtitles";

type PlaybackController = ReturnType<typeof usePlaybackSession>;

export interface TvPickerPanel {
	title: string;
	options: TvPlayerPanelOption[];
}

export function pickerPanelFor(kind: TvPickerKind, playback: PlaybackController, onDone: () => void): TvPickerPanel {
	if (kind === "audio") return { title: t().playerAudio(), options: audioPickerOptions(playback, onDone) };
	return { title: t().playerSubtitles(), options: subtitlePickerOptions(playback, onDone) };
}
