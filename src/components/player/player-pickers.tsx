import type { ReactNode } from "react";
import { OptionSheet } from "@/components/ui/option-sheet";
import { audioPickerOptions, subtitlePickerOptions } from "@/features/player/player-picker-options";
import type { usePlaybackSession } from "@/features/player/use-playback-session";
import { t } from "@/i18n/messages";

type PlaybackController = ReturnType<typeof usePlaybackSession>;

export function PlayerPickers({
	playback,
	pickerKind,
	onClose,
}: {
	playback: PlaybackController;
	pickerKind: "audio" | "subtitles" | null;
	onClose: () => void;
}): ReactNode {
	if (pickerKind === "audio") {
		return (
			<OptionSheet
				title={t().playerAudio()}
				onClose={onClose}
				options={audioPickerOptions(playback, onClose).map(({ onSelect, ...option }) => ({ ...option, onPress: onSelect }))}
			/>
		);
	}
	if (pickerKind === "subtitles") {
		return (
			<OptionSheet
				title={t().playerSubtitles()}
				onClose={onClose}
				options={subtitlePickerOptions(playback, onClose).map(({ onSelect, ...option }) => ({ ...option, onPress: onSelect }))}
			/>
		);
	}
	return null;
}
