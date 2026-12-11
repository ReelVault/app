import type { ReactNode } from "react";
import { audioPickerOptions, subtitlePickerOptions } from "@/common/features/player/player-picker-options";
import type { usePlaybackSession } from "@/common/features/player/use-playback-session";
import { t } from "@/common/i18n/messages";
import { OptionSheet } from "@/platforms/phone/ui/option-sheet";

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
