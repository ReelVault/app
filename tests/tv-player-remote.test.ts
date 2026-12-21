import { describe, expect, test } from "bun:test";

import { SEEK_STEP_SECONDS } from "@/common/features/player/player-logic";
import { TV_FOCUS } from "@/platforms/tv/screens/player/tv-player-focus";
import { decideTvRemoteCommand, type TvRemoteContext } from "@/platforms/tv/screens/player/tv-player-remote";

const idle: TvRemoteContext = { controlsVisible: true, panelOpen: false, focusedId: null, promptAvailable: false };

function context(overrides: Partial<TvRemoteContext>): TvRemoteContext {
	return { ...idle, ...overrides };
}

describe("decideTvRemoteCommand media keys", () => {
	test("play, pause and the transport keys map directly", () => {
		expect(decideTvRemoteCommand("play", idle)).toEqual({ kind: "play" });
		expect(decideTvRemoteCommand("pause", idle)).toEqual({ kind: "pause" });
		expect(decideTvRemoteCommand("playPause", idle)).toEqual({ kind: "togglePause" });
		expect(decideTvRemoteCommand("rewind", idle)).toEqual({ kind: "seek", deltaSeconds: -SEEK_STEP_SECONDS });
		expect(decideTvRemoteCommand("fastForward", idle)).toEqual({ kind: "seek", deltaSeconds: SEEK_STEP_SECONDS });
	});

	test("media keys win over the panel and hidden controls", () => {
		const everywhere = [
			context({ panelOpen: true }),
			context({ controlsVisible: false }),
			context({ controlsVisible: false, panelOpen: true, promptAvailable: true }),
		];
		for (const current of everywhere) {
			expect(decideTvRemoteCommand("playPause", current)).toEqual({ kind: "togglePause" });
			expect(decideTvRemoteCommand("fastForward", current)).toEqual({ kind: "seek", deltaSeconds: SEEK_STEP_SECONDS });
		}
	});
});

describe("decideTvRemoteCommand with the panel open", () => {
	test("select activates the focused option and the directions move focus", () => {
		const panel = context({ panelOpen: true });
		expect(decideTvRemoteCommand("select", panel)).toEqual({ kind: "activateFocus" });
		expect(decideTvRemoteCommand("up", panel)).toEqual({ kind: "move", direction: "up" });
		expect(decideTvRemoteCommand("down", panel)).toEqual({ kind: "move", direction: "down" });
		expect(decideTvRemoteCommand("left", panel)).toEqual({ kind: "move", direction: "left" });
		expect(decideTvRemoteCommand("right", panel)).toEqual({ kind: "move", direction: "right" });
	});

	test("the panel owns the keys even while controls are hidden, and unknown keys are ignored", () => {
		const panel = context({ panelOpen: true, controlsVisible: false, promptAvailable: true });
		expect(decideTvRemoteCommand("select", panel)).toEqual({ kind: "activateFocus" });
		expect(decideTvRemoteCommand("menu", panel)).toEqual({ kind: "ignore" });
	});
});

describe("decideTvRemoteCommand with hidden controls", () => {
	test("left and right seek, select plays or pauses, any other key reveals the controls", () => {
		const hidden = context({ controlsVisible: false });
		expect(decideTvRemoteCommand("left", hidden)).toEqual({ kind: "seek", deltaSeconds: -SEEK_STEP_SECONDS });
		expect(decideTvRemoteCommand("right", hidden)).toEqual({ kind: "seek", deltaSeconds: SEEK_STEP_SECONDS });
		expect(decideTvRemoteCommand("select", hidden)).toEqual({ kind: "togglePause" });
		expect(decideTvRemoteCommand("up", hidden)).toEqual({ kind: "reveal" });
		expect(decideTvRemoteCommand("menu", hidden)).toEqual({ kind: "reveal" });
	});

	test("select activates the prompt when one is available", () => {
		expect(decideTvRemoteCommand("select", context({ controlsVisible: false, promptAvailable: true }))).toEqual({
			kind: "activatePrompt",
		});
	});
});

describe("decideTvRemoteCommand with visible controls", () => {
	test("a focused bar seeks on left and right and toggles playback on select", () => {
		const bar = context({ focusedId: TV_FOCUS.bar });
		expect(decideTvRemoteCommand("left", bar)).toEqual({ kind: "seek", deltaSeconds: -SEEK_STEP_SECONDS });
		expect(decideTvRemoteCommand("right", bar)).toEqual({ kind: "seek", deltaSeconds: SEEK_STEP_SECONDS });
		expect(decideTvRemoteCommand("select", bar)).toEqual({ kind: "togglePause" });
	});

	test("the bar still moves focus up and down and ignores other keys", () => {
		const bar = context({ focusedId: TV_FOCUS.bar });
		expect(decideTvRemoteCommand("up", bar)).toEqual({ kind: "move", direction: "up" });
		expect(decideTvRemoteCommand("down", bar)).toEqual({ kind: "move", direction: "down" });
		expect(decideTvRemoteCommand("menu", bar)).toEqual({ kind: "ignore" });
	});

	test("any other focused control activates on select and moves on directions", () => {
		const play = context({ focusedId: TV_FOCUS.play });
		expect(decideTvRemoteCommand("select", play)).toEqual({ kind: "activateFocus" });
		expect(decideTvRemoteCommand("left", play)).toEqual({ kind: "move", direction: "left" });
		expect(decideTvRemoteCommand("right", play)).toEqual({ kind: "move", direction: "right" });
		expect(decideTvRemoteCommand("up", play)).toEqual({ kind: "move", direction: "up" });
		expect(decideTvRemoteCommand("down", play)).toEqual({ kind: "move", direction: "down" });
		expect(decideTvRemoteCommand("menu", play)).toEqual({ kind: "ignore" });
	});

	test("select without focus activates the current focus instead of toggling", () => {
		expect(decideTvRemoteCommand("select", context({ focusedId: null }))).toEqual({ kind: "activateFocus" });
	});
});
