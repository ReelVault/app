import { useEventListener } from "expo";
import { useVideoPlayer, type VideoPlayer, type VideoSource, VideoView } from "expo-video";
import { useEffect, useMemo, useRef } from "react";
import type { VideoEngineProps } from "./video-engine-types";

const PROGRESS_INTERVAL_SECONDS = 0.5;
const MAX_BUFFER_BYTES = 60 * 1024 * 1024;
const PRELOAD_BUFFER_SECONDS = 20;

function selectSubtitleTrack(player: VideoPlayer, index: number): void {
	player.subtitleTrack = player.availableSubtitleTracks[index] ?? null;
}

function seekPlayer(player: VideoPlayer, positionSeconds: number): void {
	player.currentTime = positionSeconds;
}

function sourceFor(uri: string, headers: Record<string, string>): VideoSource {
	if (uri.startsWith("file:")) return { uri, headers };
	return { uri, headers, contentType: "hls" };
}

export function VideoEngine({
	uri,
	headers,
	paused,
	selectedTextTrackIndex,
	videoRef,
	onLoad,
	onProgress,
	onEnd,
	onError,
}: VideoEngineProps) {
	const source = useMemo<VideoSource>(() => (uri === undefined ? null : sourceFor(uri, headers)), [uri, headers]);
	const player = useVideoPlayer(null, (instance) => {
		instance.timeUpdateEventInterval = PROGRESS_INTERVAL_SECONDS;
		instance.bufferOptions = { preferredForwardBufferDuration: PRELOAD_BUFFER_SECONDS, maxBufferBytes: MAX_BUFFER_BYTES };
	});
	const pausedRef = useRef(paused);

	useEffect(() => {
		pausedRef.current = paused;
	}, [paused]);

	useEffect(() => {
		if (source === null) return;
		player.replace(source);
		if (!pausedRef.current) player.play();
	}, [player, source]);

	useEffect(() => {
		if (paused) {
			player.pause();
		} else {
			player.play();
		}
	}, [paused, player]);

	useEffect(() => {
		videoRef.current = {
			seek: (positionSeconds) => {
				seekPlayer(player, positionSeconds);
			},
		};
		return () => {
			videoRef.current = null;
		};
	}, [player, videoRef]);

	useEventListener(player, "sourceLoad", ({ duration }) => {
		seekPlayer(player, 0);
		onLoad(duration);
		if (selectedTextTrackIndex != null) selectSubtitleTrack(player, selectedTextTrackIndex);
	});

	useEventListener(player, "timeUpdate", ({ currentTime }) => {
		onProgress(currentTime, player.duration);
	});

	useEventListener(player, "playToEnd", () => {
		if (!(player.duration > 0) || player.status !== "readyToPlay") return;
		onEnd();
	});

	useEventListener(player, "statusChange", ({ status, error }) => {
		if (status === "error") onError(error?.message ?? "Playback error");
	});

	return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} useExoShutter={false} playsInline />;
}
