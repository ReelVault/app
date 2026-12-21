import { describe, expect, test } from "bun:test";

import type { PlaybackCommand } from "@reelvault/sdk/common";

import type { PlaybackCommandActions } from "@/common/features/player/playback-commands";
import { runPlaybackCommand } from "@/common/features/player/playback-commands";

function recordingActions(): { actions: PlaybackCommandActions; calls: string[]; seeks: number[]; volumes: number[] } {
	const calls: string[] = [];
	const seeks: number[] = [];
	const volumes: number[] = [];
	return {
		calls,
		seeks,
		volumes,
		actions: {
			play: () => calls.push("play"),
			pause: () => calls.push("pause"),
			stop: () => calls.push("stop"),
			seekTo: (positionSeconds) => {
				calls.push("seek");
				seeks.push(positionSeconds);
			},
			seekBy: (relativeSeconds) => {
				calls.push("seek");
				seeks.push(relativeSeconds);
			},
			setVolume: (volume) => {
				calls.push("setVolume");
				volumes.push(volume);
			},
		},
	};
}

describe("runPlaybackCommand", () => {
	test("maps play, pause and stop to their playback actions", () => {
		const { actions, calls } = recordingActions();

		runPlaybackCommand({ type: "play" }, actions);
		runPlaybackCommand({ type: "pause" }, actions);
		runPlaybackCommand({ type: "stop" }, actions);

		expect(calls).toEqual(["play", "pause", "stop"]);
	});

	test("seeks to an absolute position and falls back to a relative offset", () => {
		const { actions, seeks } = recordingActions();

		runPlaybackCommand({ type: "seek", position: 42 }, actions);
		runPlaybackCommand({ type: "seek", relative: -10 }, actions);

		expect(seeks).toEqual([42, -10]);
	});

	test("prefers an absolute seek over a relative one and ignores a seek without a target", () => {
		const { actions, calls, seeks } = recordingActions();

		runPlaybackCommand({ type: "seek", position: 42, relative: 10 }, actions);
		runPlaybackCommand({ type: "seek" }, actions);
		runPlaybackCommand({ type: "seek", position: Number.NaN }, actions);

		expect(calls).toEqual(["seek"]);
		expect(seeks).toEqual([42]);
	});

	test("clamps the requested volume to the protocol range and ignores a missing volume", () => {
		const { actions, calls, volumes } = recordingActions();

		runPlaybackCommand({ type: "setVolume", volume: 0.4 }, actions);
		runPlaybackCommand({ type: "setVolume", volume: -1 }, actions);
		runPlaybackCommand({ type: "setVolume", volume: 2 }, actions);
		runPlaybackCommand({ type: "setVolume" }, actions);

		expect(calls).toEqual(["setVolume", "setVolume", "setVolume"]);
		expect(volumes).toEqual([0.4, 0, 1]);
	});

	test("ignores an unknown command instead of acting on it", () => {
		const { actions, calls } = recordingActions();

		runPlaybackCommand({ type: "unknown" } as unknown as PlaybackCommand, actions);

		expect(calls).toEqual([]);
	});
});
