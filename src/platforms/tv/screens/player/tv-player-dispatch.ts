import { TV_FOCUS, type TvFocusDirection } from "./tv-player-focus";
import type { TvPlayerCommand } from "./tv-player-remote";

export interface FocusActions {
	togglePause: () => void;
	seekBack: () => void;
	seekForward: () => void;
	openSubtitles: () => void;
	openAudio: () => void;
	playNext: () => void;
	skip: () => void;
	endPrimary: () => void;
	endBack: () => void;
	selectOption: (id: string) => void;
}

export function activateFocusId(id: string, actions: FocusActions): void {
	const handlers = new Map<string, () => void>([
		[TV_FOCUS.play, actions.togglePause],
		[TV_FOCUS.bar, actions.togglePause],
		[TV_FOCUS.seekBack, actions.seekBack],
		[TV_FOCUS.seekForward, actions.seekForward],
		[TV_FOCUS.subtitles, actions.openSubtitles],
		[TV_FOCUS.audio, actions.openAudio],
		[TV_FOCUS.nextEpisode, actions.playNext],
		[TV_FOCUS.promptNext, actions.playNext],
		[TV_FOCUS.skip, actions.skip],
		[TV_FOCUS.endPrimary, actions.endPrimary],
		[TV_FOCUS.endBack, actions.endBack],
	]);
	const handler = handlers.get(id);
	if (handler === undefined) actions.selectOption(id);
	else handler();
}

export interface RemoteActions {
	move: (direction: TvFocusDirection) => void;
	seek: (deltaSeconds: number) => void;
	togglePause: () => void;
	setPlayback: (paused: boolean) => void;
	activatePrompt: () => void;
	activateFocus: () => void;
	reveal: () => void;
}

export function runRemoteCommand(command: TvPlayerCommand, actions: RemoteActions): void {
	switch (command.kind) {
		case "move":
			actions.move(command.direction);
			return;
		case "seek":
			actions.seek(command.deltaSeconds);
			return;
		case "togglePause":
			actions.togglePause();
			return;
		case "play":
			actions.setPlayback(false);
			return;
		case "pause":
			actions.setPlayback(true);
			return;
		case "activatePrompt":
			actions.activatePrompt();
			return;
		case "activateFocus":
			actions.activateFocus();
			return;
		case "reveal":
			actions.reveal();
			return;
		case "ignore":
			return;
		default:
			return;
	}
}
