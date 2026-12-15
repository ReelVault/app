import { type PlaybackCommand, PlaybackCommandSchema } from "@reelvault/sdk/common";

export interface PlaybackCommandActions {
	play: () => void;
	pause: () => void;
	seekTo: (positionSeconds: number) => void;
	seekBy: (relativeSeconds: number) => void;
	stop: () => void;
	setVolume: (volume: number) => void;
}

const MIN_VOLUME = PlaybackCommandSchema.properties.volume.minimum ?? 0;
const MAX_VOLUME = PlaybackCommandSchema.properties.volume.maximum ?? 1;

export function runPlaybackCommand(command: PlaybackCommand, actions: PlaybackCommandActions): void {
	switch (command.type) {
		case "play":
			actions.play();
			return;
		case "pause":
			actions.pause();
			return;
		case "seek":
			if (typeof command.position === "number" && Number.isFinite(command.position)) {
				actions.seekTo(command.position);
			} else if (typeof command.relative === "number" && Number.isFinite(command.relative)) {
				actions.seekBy(command.relative);
			}
			return;
		case "stop":
			actions.stop();
			return;
		case "setVolume":
			if (typeof command.volume === "number" && Number.isFinite(command.volume)) {
				actions.setVolume(Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, command.volume)));
			}
			return;
		default: {
			const exhaustive: never = command.type;
			console.warn("Unknown playback command", exhaustive);
			return;
		}
	}
}
