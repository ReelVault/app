import { SEEK_STEP_SECONDS } from "@/common/features/player/player-logic";

import { TV_FOCUS, type TvFocusDirection } from "./tv-player-focus";

export type TvPlayerCommand =
	| { kind: "ignore" }
	| { kind: "reveal" }
	| { kind: "seek"; deltaSeconds: number }
	| { kind: "togglePause" }
	| { kind: "play" }
	| { kind: "pause" }
	| { kind: "activatePrompt" }
	| { kind: "move"; direction: TvFocusDirection }
	| { kind: "activateFocus" };

export interface TvRemoteContext {
	controlsVisible: boolean;
	panelOpen: boolean;
	focusedId: string | null;
	promptAvailable: boolean;
}

const IGNORE: TvPlayerCommand = { kind: "ignore" };
const REVEAL: TvPlayerCommand = { kind: "reveal" };
const TOGGLE_PAUSE: TvPlayerCommand = { kind: "togglePause" };
const ACTIVATE_PROMPT: TvPlayerCommand = { kind: "activatePrompt" };
const ACTIVATE_FOCUS: TvPlayerCommand = { kind: "activateFocus" };
const SEEK_BACK: TvPlayerCommand = { kind: "seek", deltaSeconds: -SEEK_STEP_SECONDS };
const SEEK_FORWARD: TvPlayerCommand = { kind: "seek", deltaSeconds: SEEK_STEP_SECONDS };

const MEDIA_COMMANDS: ReadonlyMap<string, TvPlayerCommand> = new Map<string, TvPlayerCommand>([
	["play", { kind: "play" }],
	["pause", { kind: "pause" }],
	["playPause", TOGGLE_PAUSE],
	["rewind", SEEK_BACK],
	["fastForward", SEEK_FORWARD],
]);

const MOVE_DIRECTIONS: ReadonlyMap<string, TvFocusDirection> = new Map<string, TvFocusDirection>([
	["up", "up"],
	["down", "down"],
	["left", "left"],
	["right", "right"],
]);

function moveCommand(eventType: string): TvPlayerCommand | null {
	const direction = MOVE_DIRECTIONS.get(eventType);
	return direction === undefined ? null : { kind: "move", direction };
}

function panelCommand(eventType: string): TvPlayerCommand {
	if (eventType === "select") return ACTIVATE_FOCUS;
	return moveCommand(eventType) ?? IGNORE;
}

function visibleCommand(eventType: string, focusedId: string | null): TvPlayerCommand {
	if (focusedId === TV_FOCUS.bar) {
		if (eventType === "left") return SEEK_BACK;
		if (eventType === "right") return SEEK_FORWARD;
		if (eventType === "select") return TOGGLE_PAUSE;
	}
	if (eventType === "select") return ACTIVATE_FOCUS;
	return moveCommand(eventType) ?? IGNORE;
}

function hiddenCommand(eventType: string, promptAvailable: boolean): TvPlayerCommand {
	if (eventType === "left") return SEEK_BACK;
	if (eventType === "right") return SEEK_FORWARD;
	if (eventType === "select") return promptAvailable ? ACTIVATE_PROMPT : TOGGLE_PAUSE;
	return REVEAL;
}

export function decideTvRemoteCommand(eventType: string, context: TvRemoteContext): TvPlayerCommand {
	const mediaCommand = MEDIA_COMMANDS.get(eventType);
	if (mediaCommand !== undefined) return mediaCommand;
	if (context.panelOpen) return panelCommand(eventType);
	if (!context.controlsVisible) return hiddenCommand(eventType, context.promptAvailable);
	return visibleCommand(eventType, context.focusedId);
}
