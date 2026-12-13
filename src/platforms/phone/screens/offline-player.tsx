import { useLocalSearchParams, useRouter } from "expo-router";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import X from "lucide-react-native/icons/x";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { offlineFileFor } from "@/common/features/downloads/offline-files";
import { createPlaybackClock, type PlaybackClock, usePlaybackDuration, usePlaybackPosition } from "@/common/features/player/playback-clock";
import { VideoEngine } from "@/common/features/player/video-engine";
import type { EngineVideoRef } from "@/common/features/player/video-engine-types";
import { t } from "@/common/i18n/messages";
import { formatClock } from "@/common/lib/duration";
import { iconSize, overlay, radius, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { Row } from "@/common/ui/row";
import { rowStyle } from "@/common/ui/row-style";
import { Stack } from "@/common/ui/stack";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";

// Stable reference: a fresh object per render would make VideoEngine reload the source on every progress tick.
const NO_HEADERS: Record<string, string> = {};

const SEEK_STEP_SECONDS = 10;

function clockLabel(current: number, total: number): string {
	return `${formatClock(current)} / ${formatClock(total)}`;
}

/** The only subscriber to the position tick, so playback re-renders this label and not the screen. */
function ClockLabel({ clock }: { clock: PlaybackClock }): ReactNode {
	const position = usePlaybackPosition(clock);
	const duration = usePlaybackDuration(clock);
	return <AppText variant="label">{clockLabel(position, duration)}</AppText>;
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: overlay.black,
	},
	fill: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	topBar: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		paddingHorizontal: spacing.lg,
		paddingBottom: spacing.md,
	},
	center: {
		...rowStyle({ gap: "xl", align: "center", justify: "center" }),
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	bottomBar: {
		position: "absolute",
		bottom: 0,
		left: 0,
		right: 0,
		alignItems: "center",
		paddingBottom: spacing.xxl,
	},
	round: {
		width: 56,
		height: 56,
		borderRadius: radius.lg,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: overlay.medium,
	},
	message: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		padding: spacing.xl,
		gap: spacing.lg,
	},
});

export default function OfflinePlayerScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const { jobId } = useLocalSearchParams<{ jobId: string }>();
	const id = typeof jobId === "string" ? jobId : "";
	// The File getter stats synchronously: resolve it once per id instead of on every render.
	const file = useMemo(() => offlineFileFor(id), [id]);
	const available = useMemo(() => id.length > 0 && file.exists, [id, file]);
	const videoRef = useRef<EngineVideoRef | null>(null);
	const [clock] = useState(createPlaybackClock);
	const [paused, setPaused] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [engineError, setEngineError] = useState<string | null>(null);

	const seekBy = (delta: number): void => {
		const position = clock.getPosition();
		const duration = clock.getDuration();
		const target = Math.min(Math.max(0, position + delta), duration > 0 ? duration : position + delta);
		videoRef.current?.seek(target);
		clock.setPosition(target);
	};

	const handleLoad = useCallback((durationSeconds: number) => clock.setDuration(durationSeconds), [clock]);
	const handleProgress = useCallback(
		(positionSeconds: number, durationSeconds: number) => {
			clock.setPosition(positionSeconds);
			if (durationSeconds > 0) clock.setDuration(durationSeconds);
		},
		[clock],
	);
	const handleEnd = useCallback(() => setPaused(true), []);
	const handleError = useCallback((message: string) => setEngineError(message || t().offlinePlayerError()), []);

	const renderMessage = (text: string): ReactNode => (
		<Stack gap="lg" align="center" justify="center" style={styles.message}>
			<AppText variant="heading">{text}</AppText>
			<AppButton label={t().offlineBack()} variant="tonal" onPress={() => router.back()} />
		</Stack>
	);

	if (!available) return <View style={styles.root}>{renderMessage(t().offlineMissing())}</View>;
	if (engineError !== null) return <View style={styles.root}>{renderMessage(engineError)}</View>;

	return (
		<View style={styles.root}>
			<View style={styles.fill}>
				<VideoEngine
					uri={file.uri}
					headers={NO_HEADERS}
					paused={paused}
					videoRef={videoRef}
					onLoad={handleLoad}
					onProgress={handleProgress}
					onEnd={handleEnd}
					onError={handleError}
				/>
			</View>
			<AppPressable style={styles.fill} onPress={() => setControlsVisible((visible) => !visible)} accessibilityRole="button" />
			{controlsVisible ? (
				<>
					<Row
						gap="md"
						align="center"
						justify="flex-start"
						style={[styles.topBar, { paddingTop: insets.top + 12 }]}
						pointerEvents="box-none"
					>
						<AppPressable
							style={styles.round}
							onPress={() => router.back()}
							accessibilityRole="button"
							accessibilityLabel={t().offlineBack()}
						>
							<X size={iconSize.lg} color={colors.textPrimary} />
						</AppPressable>
						<AppText variant="label">{t().offlineBadge()}</AppText>
					</Row>
					<View style={styles.center} pointerEvents="box-none">
						<AppPressable
							style={styles.round}
							onPress={() => seekBy(-SEEK_STEP_SECONDS)}
							accessibilityRole="button"
							accessibilityLabel={`-${SEEK_STEP_SECONDS}s`}
						>
							<RotateCcw size={iconSize.lg} color={colors.textPrimary} />
						</AppPressable>
						<AppPressable
							style={styles.round}
							onPress={() => setPaused((value) => !value)}
							accessibilityRole="button"
							accessibilityLabel={paused ? t().remotePlay() : t().remotePause()}
						>
							{paused ? <Play size={iconSize.xl} color={colors.textPrimary} /> : <Pause size={iconSize.xl} color={colors.textPrimary} />}
						</AppPressable>
						<AppPressable
							style={styles.round}
							onPress={() => seekBy(SEEK_STEP_SECONDS)}
							accessibilityRole="button"
							accessibilityLabel={`+${SEEK_STEP_SECONDS}s`}
						>
							<RotateCw size={iconSize.lg} color={colors.textPrimary} />
						</AppPressable>
					</View>
					<View style={styles.bottomBar} pointerEvents="none">
						<ClockLabel clock={clock} />
					</View>
				</>
			) : null}
		</View>
	);
}
