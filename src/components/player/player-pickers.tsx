import type { ReactNode } from "react";
import { OptionSheet } from "@/components/ui/option-sheet";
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
				options={(playback.view?.mediaFile.audioStreams ?? []).map((stream, listIndex) => {
					const baseLabel = stream.title ?? stream.language ?? t().playerAudioTrackNo(listIndex + 1);
					return {
						key: String(stream.index),
						label: stream.isVisualImpaired === true ? `${baseLabel} • AD` : baseLabel,
						selected: playback.session?.audioStreamIndex === stream.index,
						onPress: () => {
							if (typeof stream.index === "number") playback.changeAudioStream(stream.index);
							onClose();
						},
					};
				})}
			/>
		);
	}
	if (pickerKind === "subtitles") {
		return (
			<OptionSheet
				title={t().playerSubtitles()}
				onClose={onClose}
				options={[
					{
						key: "off",
						label: t().playerSubtitlesOff(),
						selected: !playback.subtitlesVisible,
						onPress: () => {
							playback.changeSubtitle(null);
							onClose();
						},
					},
					...(playback.view?.subtitles ?? []).map((track) => {
						const tags = [
							track.isForced ? "Forced" : null,
							track.isHearingImpaired ? "SDH" : null,
							track.machineTranslated === true ? "MT" : null,
						];
						const parts = [track.language, track.label, ...tags].filter((part) => part !== null);
						return {
							key: track.id,
							label: [...new Set(parts)].join(" • "),
							selected: playback.subtitlesVisible && playback.session?.subtitleId === track.id,
							onPress: () => {
								playback.changeSubtitle(track.id);
								onClose();
							},
						};
					}),
				]}
			/>
		);
	}
	return null;
}
