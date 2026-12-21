import { useLocalSearchParams } from "expo-router";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { type ReactNode, useCallback, useState } from "react";
import { ActivityIndicator, findNodeHandle, StyleSheet, View } from "react-native";

import { playerLoadingVisible } from "@/common/features/player/player-layout";
import { usePlayerScreen } from "@/common/features/player/use-player-screen";
import { VideoEngine } from "@/common/features/player/video-engine";
import { t } from "@/common/i18n/messages";
import { backOr } from "@/common/lib/back-or";
import { overlay } from "@/common/lib/theme";
import { TvPlayerControls, TvSeekToast } from "@/platforms/tv/screens/player/tv-player-controls";
import { TvPlayerPanel } from "@/platforms/tv/screens/player/tv-player-panel";
import { TvSkipPrompts } from "@/platforms/tv/screens/player/tv-skip-button";
import { TvSubtitleOverlay } from "@/platforms/tv/screens/player/tv-subtitle-overlay";
import { useTvPlayerController } from "@/platforms/tv/screens/player/use-tv-player-controller";
import { tvColors } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvStatePanel } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: overlay.black,
	},
	loading: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		alignItems: "center",
		justifyContent: "center",
		gap: 16,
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
		<View pointerEvents="none" style={styles.loading}>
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
	const {
		playback,
		preferences,
		videoRef,
		clock,
		paused,
		ended,
		markers,
		nextEpisode,
		shownDuration,
		streamStartTime,
		subtitleDelayMs,
		engineBuffering,
		handleBufferingChange,
	} = player;
	const { handleLoad, handleProgress, handleEngineError } = player;
	const { controlsShown, effectiveFocus, pickerContent, seekToastStore, skipVisible, nextVisible, handleEnd, activateFocus, seekBy } =
		controller;
	const { surfaceTag, attachSurface } = useSurfaceTag();

	const onVideoEnd = useCallback(() => {
		if (playback.session !== undefined) handleEnd();
	}, [handleEnd, playback.session]);

	const onVideoError = useCallback(
		(message: string) => {
			if (playback.session !== undefined) handleEngineError(message);
		},
		[handleEngineError, playback.session],
	);

	return (
		<View style={styles.root}>
			<VideoEngine
				uri={playback.playlistUrl}
				headers={playback.requestHeaders}
				paused={paused}
				videoRef={videoRef}
				onLoad={handleLoad}
				onProgress={handleProgress}
				onEnd={onVideoEnd}
				onError={onVideoError}
				onBufferingChange={handleBufferingChange}
			/>
			<View
				ref={attachSurface}
				focusable
				accessible={false}
				importantForAccessibility="no"
				nextFocusUp={surfaceTag}
				nextFocusDown={surfaceTag}
				nextFocusLeft={surfaceTag}
				nextFocusRight={surfaceTag}
				style={StyleSheet.absoluteFill}
			/>
			<TvPlayerControls
				visible={controlsShown}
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
				previewSeconds={controller.previewSeconds}
				onActivate={activateFocus}
				onSeekBy={seekBy}
			/>
			<TvSubtitleOverlay
				clock={clock}
				streamStartTime={streamStartTime}
				cues={playback.cues}
				subtitlesVisible={playback.subtitlesVisible}
				subtitleDelayMs={subtitleDelayMs}
				raised={controlsShown}
				preferences={preferences.data}
			/>
			<TvSkipPrompts
				skipVisible={skipVisible}
				nextVisible={nextVisible}
				raised={controlsShown}
				focusedId={effectiveFocus}
				onActivate={activateFocus}
			/>
			{playerLoadingVisible({
				sessionReady: playback.session !== undefined,
				buffering: engineBuffering,
				hasError: false,
			}) ? (
				<PlayerLoading />
			) : null}
			<TvSeekToast store={seekToastStore} />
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

	if (failure !== undefined) return <PlayerFailure message={failure} onBack={() => backOr(router, "/(main)/home")} onRetry={onRetry} />;
	return <PlayerSurface player={player} controller={controller} />;
}
