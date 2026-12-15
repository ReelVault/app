import { useEffect, useRef } from "react";
import type { EngineVideoRef } from "@/common/features/player/video-engine-types";
import { subscribePlaybackSessionCommands } from "@/common/features/realtime/playback-session-commands";
import { noop } from "@/common/lib/noop";
import { runTvPlaybackCommand, type TvPlaybackCommandActions } from "./tv-playback-commands";

interface TvPlaybackCommandOptions {
	sessionId: string | undefined;
	setPlayback: (paused: boolean) => void;
	stopPlayback: () => void;
	applySeek: (targetSeconds: number) => void;
	readCurrentSeconds: () => number;
	videoRef: { current: EngineVideoRef | null };
}

export function useTvPlaybackCommands({
	sessionId,
	setPlayback,
	stopPlayback,
	applySeek,
	readCurrentSeconds,
	videoRef,
}: TvPlaybackCommandOptions): void {
	const actionsRef = useRef<TvPlaybackCommandActions>({
		play: noop,
		pause: noop,
		seekTo: noop,
		seekBy: noop,
		stop: noop,
		setVolume: noop,
	});

	useEffect(() => {
		actionsRef.current = {
			play: () => setPlayback(false),
			pause: () => setPlayback(true),
			seekTo: (positionSeconds) => applySeek(positionSeconds),
			seekBy: (relativeSeconds) => applySeek(readCurrentSeconds() + relativeSeconds),
			stop: () => stopPlayback(),
			setVolume: (volume) => videoRef.current?.setVolume(volume),
		};
	});

	useEffect(() => {
		if (sessionId === undefined || sessionId.length === 0) return noop;
		return subscribePlaybackSessionCommands(sessionId, (event) => {
			runTvPlaybackCommand(event.command, actionsRef.current);
		});
	}, [sessionId]);
}
