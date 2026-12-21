import type { PlaybackCommand, PlaybackSessionSummary } from "@reelvault/sdk";
import { Image } from "expo-image";
import Cast from "lucide-react-native/icons/cast";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Square from "lucide-react-native/icons/square";
import Volume2 from "lucide-react-native/icons/volume-2";
import VolumeX from "lucide-react-native/icons/volume-x";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { formatTime } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { resolveImageUrl } from "@/common/lib/media-images";
import { noop } from "@/common/lib/noop";
import { useTheme } from "@/common/lib/theme-context";
import { createPendingClear } from "@/platforms/phone/features/remote/pending-clear";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";
import { Scrubber } from "@/platforms/phone/ui/scrubber";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, radius, spacing } from "@/platforms/phone/ui/tokens";

const SEEK_STEP_SECONDS = 10;
const DEFAULT_VOLUME = 0.5;
// The player reports its state on its own schedule; hold the optimistic value until a fresh report is likely in.
const SETTLE_MS = 4_000;
const POSTER_WIDTH = 72;
const SIDE_BUTTON = 56;
const MAIN_BUTTON = 72;

const styles = StyleSheet.create({
	card: {
		padding: spacing.lg,
		borderRadius: radius.lg,
		gap: spacing.lg,
	},
	poster: {
		width: POSTER_WIDTH,
		aspectRatio: 2 / 3,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
	},
	meta: {
		flex: 1,
		gap: spacing.xs,
	},
	statusDot: {
		width: 8,
		height: 8,
		borderRadius: radius.full,
	},
	badge: {
		alignSelf: "flex-start",
		paddingHorizontal: spacing.sm,
		paddingVertical: spacing.hairline,
		borderRadius: radius.full,
	},
	times: {
		justifyContent: "space-between",
	},
	scrubber: {
		flex: 0,
		alignSelf: "stretch",
		marginVertical: -spacing.md,
	},
	round: {
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.full,
	},
	side: {
		width: SIDE_BUTTON,
		height: SIDE_BUTTON,
	},
	main: {
		width: MAIN_BUTTON,
		height: MAIN_BUTTON,
	},
	volumeSlider: {
		flex: 1,
	},
	volumeIcon: {
		width: 40,
		height: 40,
		alignItems: "center",
		justifyContent: "center",
	},
	volumeValue: {
		width: 40,
		textAlign: "right",
	},
	stop: {
		alignSelf: "center",
		paddingHorizontal: spacing.xl,
		paddingVertical: spacing.sm,
		borderRadius: radius.full,
		minHeight: 44,
	},
});

type Send = (command: PlaybackCommand, onSettled?: () => void) => void;

function SessionHeader({
	session,
	serverUrl,
	paused,
}: {
	session: PlaybackSessionSummary;
	serverUrl: string | undefined;
	paused: boolean;
}) {
	const { colors } = useTheme();
	const posterUri = session.posterImageId
		? resolveImageUrl(serverUrl, session.posterImageId, { width: 200, height: 300, cacheKey: session.posterImageUpdatedAt ?? undefined })
		: undefined;
	const modeLabel = session.mode === "transcode" ? t().remoteModeTranscode() : t().remoteModeDirect();

	return (
		<Row gap="lg" align="center">
			<View style={[styles.poster, { backgroundColor: colors.surfaceElevated }]}>
				{posterUri ? (
					<Image
						source={{ uri: posterUri }}
						style={StyleSheet.absoluteFill}
						contentFit="cover"
						transition={{ duration: 150, skipOnCacheHit: "all" }}
						cachePolicy="memory-disk"
					/>
				) : (
					<Cast size={iconSize.lg} color={colors.textMuted} />
				)}
			</View>
			<View style={styles.meta}>
				<AppText variant="heading" numberOfLines={2}>
					{session.title ?? t().remoteTitle()}
				</AppText>
				<Row gap="sm" align="center">
					<View style={[styles.statusDot, { backgroundColor: paused ? colors.warning : colors.success }]} />
					<AppText variant="caption">{paused ? t().remotePaused() : t().remotePlaying()}</AppText>
				</Row>
				<View style={[styles.badge, { backgroundColor: colors.surfaceElevated }]}>
					<AppText variant="caption">{modeLabel}</AppText>
				</View>
			</View>
		</Row>
	);
}

interface TransportProps {
	paused: boolean;
	position: number;
	duration: number | null;
	send: Send;
	onPendingPosition: (value: number | null) => void;
	onPendingPaused: (value: boolean | null) => void;
}

function Transport({ paused, position, duration, send, onPendingPosition, onPendingPaused }: TransportProps) {
	const { colors } = useTheme();
	const [pendingClear] = useState(() => createPendingClear());

	useEffect(
		() => () => {
			pendingClear.cancelAll();
		},
		[pendingClear],
	);

	function seekTo(target: number) {
		const clamped = Math.max(0, duration === null ? target : Math.min(duration, target));
		onPendingPosition(clamped);
		send({ type: "seek", position: Math.round(clamped) }, () =>
			pendingClear.schedule("position", SETTLE_MS, () => onPendingPosition(null)),
		);
	}

	function seekBy(relative: number) {
		const target = position + relative;
		const clamped = Math.max(0, duration === null ? target : Math.min(duration, target));
		onPendingPosition(clamped);
		send({ type: "seek", relative }, () => pendingClear.schedule("position", SETTLE_MS, () => onPendingPosition(null)));
	}

	function togglePlayback() {
		onPendingPaused(!paused);
		send({ type: paused ? "play" : "pause" }, () => pendingClear.schedule("paused", SETTLE_MS, () => onPendingPaused(null)));
	}

	return (
		<>
			<Stack gap="xs">
				{duration !== null && duration > 0 ? (
					<Scrubber
						style={styles.scrubber}
						value={position}
						max={duration}
						onSeekCommit={seekTo}
						accessibilityLabel={`${formatTime(position)} / ${formatTime(duration)}`}
						onAccessibilityIncrement={() => seekTo(position + SEEK_STEP_SECONDS)}
						onAccessibilityDecrement={() => seekTo(position - SEEK_STEP_SECONDS)}
					/>
				) : null}
				<Row style={styles.times}>
					<AppText variant="caption">{formatTime(position)}</AppText>
					<AppText variant="caption">{duration === null ? "--:--" : formatTime(duration)}</AppText>
				</Row>
			</Stack>
			<Row gap="xl" align="center" justify="center">
				<AppPressable
					accessibilityLabel={t().remoteBack10()}
					style={[styles.round, styles.side, { backgroundColor: colors.surfaceElevated }]}
					onPress={() => seekBy(-SEEK_STEP_SECONDS)}
				>
					<RotateCcw size={iconSize.lg} color={colors.textPrimary} />
				</AppPressable>
				<AppPressable
					accessibilityLabel={paused ? t().remotePlay() : t().remotePause()}
					style={[styles.round, styles.main, { backgroundColor: colors.accent }]}
					onPress={togglePlayback}
				>
					{paused ? <Play size={iconSize.xl} color={colors.onAccent} /> : <Pause size={iconSize.xl} color={colors.onAccent} />}
				</AppPressable>
				<AppPressable
					accessibilityLabel={t().remoteForward10()}
					style={[styles.round, styles.side, { backgroundColor: colors.surfaceElevated }]}
					onPress={() => seekBy(SEEK_STEP_SECONDS)}
				>
					<RotateCw size={iconSize.lg} color={colors.textPrimary} />
				</AppPressable>
			</Row>
		</>
	);
}

function VolumeRow({ send }: { send: Send }) {
	const { colors } = useTheme();
	const [volume, setVolume] = useState(DEFAULT_VOLUME);
	const volumeBeforeMute = useRef(DEFAULT_VOLUME);

	function changeVolume(next: number) {
		setVolume(next);
		send({ type: "setVolume", volume: next });
	}

	function toggleMute() {
		if (volume > 0) {
			volumeBeforeMute.current = volume;
			changeVolume(0);
		} else {
			changeVolume(volumeBeforeMute.current > 0 ? volumeBeforeMute.current : DEFAULT_VOLUME);
		}
	}

	const volumeLabel = `${Math.round(volume * 100)}%`;

	return (
		<Row gap="sm" align="center">
			<AppPressable
				accessibilityLabel={volume === 0 ? t().remoteUnmute() : t().remoteMute()}
				style={styles.volumeIcon}
				onPress={toggleMute}
			>
				{volume === 0 ? <VolumeX size={iconSize.lg} color={colors.danger} /> : <Volume2 size={iconSize.lg} color={colors.textPrimary} />}
			</AppPressable>
			<Scrubber
				style={styles.volumeSlider}
				value={volume}
				max={1}
				onSeekCommit={changeVolume}
				accessibilityLabel={`${t().remoteVolume()} ${volumeLabel}`}
				onAccessibilityIncrement={() => changeVolume(Math.min(1, Math.max(0, volume + 0.1)))}
				onAccessibilityDecrement={() => changeVolume(Math.min(1, Math.max(0, volume - 0.1)))}
			/>
			<AppText variant="caption" style={styles.volumeValue}>
				{volumeLabel}
			</AppText>
		</Row>
	);
}

interface RemoteSessionCardProps {
	session: PlaybackSessionSummary;
	serverUrl: string | undefined;
	onCommand: (sessionId: string, command: PlaybackCommand, onSettled: () => void) => void;
	onStop: (sessionId: string) => void;
}

export function RemoteSessionCard({ session, serverUrl, onCommand, onStop }: RemoteSessionCardProps) {
	const { colors } = useTheme();
	const duration = session.durationSeconds ?? null;
	const [pendingPosition, setPendingPosition] = useState<number | null>(null);
	const [pendingPaused, setPendingPaused] = useState<boolean | null>(null);
	const paused = pendingPaused ?? session.paused === true;
	const position = pendingPosition ?? session.positionSeconds ?? 0;

	const send: Send = (command, onSettled = noop) => onCommand(session.sessionId, command, onSettled);

	return (
		<View style={[styles.card, { backgroundColor: colors.surface }]}>
			<SessionHeader session={session} serverUrl={serverUrl} paused={paused} />
			<Transport
				paused={paused}
				position={position}
				duration={duration}
				send={send}
				onPendingPosition={setPendingPosition}
				onPendingPaused={setPendingPaused}
			/>
			<VolumeRow send={send} />
			<AppPressable
				accessibilityLabel={t().remoteStop()}
				style={[styles.round, styles.stop, { backgroundColor: colors.danger }]}
				onPress={() => onStop(session.sessionId)}
			>
				<Row gap="sm" align="center">
					<Square size={iconSize.md} color={colors.onDanger} />
					<AppText variant="label" color={colors.onDanger}>
						{t().remoteStop()}
					</AppText>
				</Row>
			</AppPressable>
		</View>
	);
}
