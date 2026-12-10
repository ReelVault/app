import { useLocalSearchParams } from "expo-router";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { type ReactNode, useCallback, useState } from "react";
import { ActivityIndicator, findNodeHandle, StyleSheet, View } from "react-native";
import { usePlayerScreen } from "@/features/player/use-player-screen";
import { VideoEngine } from "@/features/player/video-engine";
import { t } from "@/i18n/messages";
import { overlay } from "@/lib/theme";
import { TvPlayerControls, TvSeekToast } from "@/tv/player/tv-player-controls";
import { TvPlayerPanel } from "@/tv/player/tv-player-panel";
import { TvSkipPrompts } from "@/tv/player/tv-skip-button";
import { TvSubtitleOverlay } from "@/tv/player/tv-subtitle-overlay";
import { useTvPlayerController } from "@/tv/player/use-tv-player-controller";
import { TvButton } from "@/tv/ui/tv-button";
import { TvStatePanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors } from "@/tv/ui/tv-theme";

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: overlay.black,
	},
	loading: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 16,
		backgroundColor: tvColors.background,
	},
});

type Player = ReturnType<typeof usePlayerScreen>;
type Controller = ReturnType<typeof useTvPlayerController>;

export default function TvPlayerScreen() {
	const { mediaFileId } = useLocalSearchParams<{ mediaFileId: string }>();
	const fileId = typeof mediaFileId === "string" ? mediaFileId : "";
	const [retryNonce, setRetryNonce] = useState(0);
	return <PlayerScreenContent key={`${fileId}:${retryNonce}`} fileId={fileId} onRetry={() => setRetryNonce((nonce) => nonce + 1)} />;
}

function PlayerFailure({ message, onBack, onRetry }: { message: string; onBack: () => void; onRetry: () => void }): ReactNode {
	return (
		<TvStatePanel icon={TriangleAlert} title={t().playerStartFailed()} message={message}>
			<TvButton label={t().goBack()} onPress={onBack} />
			<TvButton primary label={t().playerRetry()} onPress={onRetry} />
		</TvStatePanel>
	);
}

function PlayerLoading(): ReactNode {
	return (
		<View style={styles.loading}>
			<ActivityIndicator color={tvColors.accent} size="large" />
			<TvText variant="body">{t().loadingGeneric()}</TvText>
		</View>
	);
}

function useSurfaceTag() {
	const [surfaceTag, setSurfaceTag] = useState<number | undefined>();
	const attachSurface = useCallback((node: Parameters<typeof findNodeHandle>[0]) => {
		setSurfaceTag(node === null ? undefined : (findNodeHandle(node) ?? undefined));
	}, []);
	return { surfaceTag, attachSurface };
}

function PlayerSurface({ player, controller }: { player: Player; controller: Controller }): ReactNode {
	const { playback, videoRef, clock, paused, ended, markers, nextEpisode, shownDuration, streamStartTime, subtitleDelayMs } = player;
	const { handleLoad, handleProgress, handleEngineError } = player;
	const { controlsShown, effectiveFocus, pickerContent, seekToast, skipVisible, nextVisible } = controller;
	const { surfaceTag, attachSurface } = useSurfaceTag();

	return (
		<View style={styles.root}>
			<VideoEngine
				uri={playback.playlistUrl}
				headers={playback.requestHeaders}
				paused={paused}
				selectedTextTrackIndex={playback.embeddedSubtitleStreamIndex}
				videoRef={videoRef}
				onLoad={handleLoad}
				onProgress={handleProgress}
				onEnd={controller.handleEnd}
				onError={handleEngineError}
			/>
			<View
				ref={attachSurface}
				focusable
				nextFocusUp={surfaceTag}
				nextFocusDown={surfaceTag}
				nextFocusLeft={surfaceTag}
				nextFocusRight={surfaceTag}
				style={StyleSheet.absoluteFill}
			/>
			{controlsShown ? (
				<TvPlayerControls
					title={controller.mediaTitle}
					episodeLabel={controller.episodeLabel}
					paused={paused}
					ended={ended}
					clock={clock}
					streamStartTime={streamStartTime}
					shownDuration={shownDuration}
					markers={markers}
					showSubtitles={controller.showSubtitles}
					showAudio={controller.showAudio}
					hasNext={nextEpisode !== null}
					focusedId={effectiveFocus}
				/>
			) : null}
			<TvSubtitleOverlay
				clock={clock}
				streamStartTime={streamStartTime}
				cues={playback.cues}
				subtitlesVisible={playback.subtitlesVisible}
				subtitleDelayMs={subtitleDelayMs}
				raised={controlsShown}
			/>
			<TvSkipPrompts skipVisible={skipVisible} nextVisible={nextVisible} raised={controlsShown} focusedId={effectiveFocus} />
			{seekToast !== null ? <TvSeekToast label={seekToast.label} time={seekToast.time} /> : null}
			{pickerContent !== null ? (
				<TvPlayerPanel title={pickerContent.title} options={pickerContent.options} focusedId={effectiveFocus} />
			) : null}
		</View>
	);
}

function PlayerScreenContent({ fileId, onRetry }: { fileId: string; onRetry: () => void }): ReactNode {
	const player = usePlayerScreen(fileId);
	const controller = useTvPlayerController(player, onRetry);
	const { playback, engineError, router } = player;
	const failure = playback.error ?? engineError;

	if (failure !== undefined) return <PlayerFailure message={failure} onBack={() => router.back()} onRetry={onRetry} />;
	if (playback.session === undefined) return <PlayerLoading />;
	return <PlayerSurface player={player} controller={controller} />;
}
