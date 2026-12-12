import { useEventListener } from "expo";
import { useVideoPlayer, type VideoPlayer, type VideoSource, VideoView } from "expo-video";
import { memo, useEffect, useRef } from "react";
import { isTvBuild } from "@/common/lib/build-variant";
import type { VideoEngineProps } from "./video-engine-types";

const PROGRESS_INTERVAL_SECONDS = 0.5;
const MAX_BUFFER_BYTES = isTvBuild ? 24 * 1024 * 1024 : 60 * 1024 * 1024;
const PRELOAD_BUFFER_SECONDS = isTvBuild ? 10 : 20;

/** Native getters throw once the player is released; listeners can still fire in that window. */
function safely<T>(read: () => T, fallback: T): T {
	try {
		return read();
	} catch {
		return fallback;
	}
}

function selectSubtitleTrack(player: VideoPlayer, index: number): void {
	const tracks = safely(() => player.availableSubtitleTracks, []);
	if (tracks.length === 0) return;
	player.subtitleTrack = tracks[index] ?? null;
}

function seekPlayer(player: VideoPlayer, positionSeconds: number): void {
	player.currentTime = positionSeconds;
}

function sourceFor(uri: string, headers: Record<string, string>): VideoSource {
	if (uri.startsWith("file:")) return { uri, headers };
	return { uri, headers, contentType: "hls" };
}

export const VideoEngine = memo(function VideoEngine({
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
	const player = useVideoPlayer(null, (instance) => {
		instance.timeUpdateEventInterval = PROGRESS_INTERVAL_SECONDS;
		instance.bufferOptions = {
			minBufferForPlayback: 5,
			preferredForwardBufferDuration: PRELOAD_BUFFER_SECONDS,
			maxBufferBytes: MAX_BUFFER_BYTES,
		};
		instance.maxResolution = isTvBuild ? { width: 1920, height: 1080 } : null;
	});
	const pausedRef = useRef(paused);
	const sourceUriRef = useRef<string | null>(null);

	useEffect(() => {
		pausedRef.current = paused;
	}, [paused]);

	useEffect(() => {
		if (uri === undefined || sourceUriRef.current === uri) return;
		sourceUriRef.current = uri;
		player.replace(sourceFor(uri, headers));
		if (!pausedRef.current) player.play();
	}, [player, uri, headers]);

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
		safely(() => {
			if (selectedTextTrackIndex != null) selectSubtitleTrack(player, selectedTextTrackIndex);

			return true;
		}, false);
		onLoad(duration);
	});

	useEventListener(player, "timeUpdate", ({ currentTime }) => {
		onProgress(
			currentTime,
			safely(() => player.duration, 0),
		);
	});

	useEventListener(player, "playToEnd", () => {
		const duration = safely(() => player.duration, 0);
		if (!(duration > 0) || safely(() => player.status, "idle") !== "readyToPlay") return;
		onEnd();
	});

	useEventListener(player, "statusChange", ({ status, error }) => {
		if (status === "error") onError(error?.message ?? "Playback error");
	});

	return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} useExoShutter={false} playsInline />;
});
