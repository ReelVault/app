import { LinearGradient } from "expo-linear-gradient";
import AudioLines from "lucide-react-native/icons/audio-lines";
import Captions from "lucide-react-native/icons/captions";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import FastForward from "lucide-react-native/icons/fast-forward";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import Rewind from "lucide-react-native/icons/rewind";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import SkipForward from "lucide-react-native/icons/skip-forward";
import { type ReactNode, useMemo, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";

import { type PlaybackClock, usePlaybackSeconds } from "@/common/features/player/playback-clock";
import { formatTime, SEEK_STEP_SECONDS, type SkipMarker } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvText } from "@/platforms/tv/ui/tv-text";

import type { SeekToastStore } from "./seek-toast-store";
import { TvPlayerPillButton, TvPlayerRoundButton } from "./tv-player-buttons";
import { TV_FOCUS } from "./tv-player-focus";

const SEEK_ACTIONS = [{ name: "increment" }, { name: "decrement" }];

const TRACK_IDLE_HEIGHT = tvSize(4);
const TRACK_FOCUSED_HEIGHT = tvSize(8);
const THUMB_SIZE = tvSize(18);
const TRACK_HIT_HEIGHT = tvSize(32);
const TIME_LABEL_WIDTH = tvSize(84);
const MARKER_COLOR = "rgba(255,255,255,0.4)";
const TRACK_COLOR = "rgba(255,255,255,0.25)";
const TOP_SCRIM = ["rgba(6,6,6,0.9)", "rgba(6,6,6,0)"] as const;
const BOTTOM_SCRIM = ["rgba(6,6,6,0)", "rgba(6,6,6,0.94)"] as const;
const SCRIM_START = { x: 0, y: 0 };
const SCRIM_END = { x: 0, y: 1 };

const styles = StyleSheet.create({
	controlsVisible: {
		opacity: 1,
	},
	controlsHidden: {
		opacity: 0,
	},
	topScrim: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		height: tvSize(180),
	},
	bottomScrim: {
		position: "absolute",
		bottom: 0,
		left: 0,
		right: 0,
		height: tvSize(260),
	},
	titleBlock: {
		position: "absolute",
		top: tvMetrics.safeTop,
		left: tvMetrics.safeX,
		right: tvMetrics.safeX,
		gap: 4,
	},
	endCard: {
		position: "absolute",
		top: 0,
		bottom: 0,
		left: 0,
		right: 0,
		alignItems: "center",
		justifyContent: "center",
		gap: 20,
	},
	endActions: {
		flexDirection: "row",
		gap: tvMetrics.gap,
	},
	bottomBlock: {
		position: "absolute",
		left: tvMetrics.safeX,
		right: tvMetrics.safeX,
		bottom: tvMetrics.safeBottom,
		gap: 20,
	},
	progressRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
	},
	timeStart: {
		width: TIME_LABEL_WIDTH,
		textAlign: "left",
	},
	timeEnd: {
		width: TIME_LABEL_WIDTH,
		textAlign: "right",
	},
	progressHit: {
		flex: 1,
		height: TRACK_HIT_HEIGHT,
		justifyContent: "center",
	},
	track: {
		width: "100%",
		borderRadius: 999,
		overflow: "hidden",
		backgroundColor: TRACK_COLOR,
	},
	fill: {
		position: "absolute",
		top: 0,
		bottom: 0,
		left: 0,
		right: 0,
		borderRadius: 0,
		backgroundColor: tvColors.accent,
	},
	thumb: {
		position: "absolute",
		top: (TRACK_HIT_HEIGHT - THUMB_SIZE) / 2,
		width: THUMB_SIZE,
		height: THUMB_SIZE,
		marginLeft: -THUMB_SIZE / 2,
		borderRadius: THUMB_SIZE / 2,
		backgroundColor: tvColors.textPrimary,
	},
	marker: {
		position: "absolute",
		top: 0,
		bottom: 0,
		backgroundColor: MARKER_COLOR,
	},
	buttonRow: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 24,
	},
	toastAnchor: {
		position: "absolute",
		top: tvMetrics.safeTop * 2,
		left: 0,
		right: 0,
		alignItems: "center",
	},
	toast: {
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
		paddingHorizontal: 24,
		paddingVertical: 12,
		borderRadius: 999,
		backgroundColor: "rgba(6,6,6,0.82)",
	},
});

function percentOf(seconds: number, totalSeconds: number): `${number}%` {
	return totalSeconds > 0 ? `${(seconds / totalSeconds) * 100}%` : "0%";
}

interface TvProgressRowProps {
	clock: PlaybackClock;
	streamStartTime: number;
	shownDuration: number;
	markers: readonly SkipMarker[];
	focused: boolean;
	/** Where a seek in progress will land; shown instead of the playback position. */
	previewSeconds: number | null;
	onSeek: (deltaSeconds: number) => void;
}

function TvProgressRow({ clock, streamStartTime, shownDuration, markers, focused, previewSeconds, onSeek }: TvProgressRowProps): ReactNode {
	const playbackSeconds = streamStartTime + usePlaybackSeconds(clock);
	const absolutePosition = previewSeconds ?? playbackSeconds;
	const remainingLabel = `-${formatTime(Math.max(0, shownDuration - absolutePosition))}`;
	const positionLabel = `${formatTime(absolutePosition)} / ${formatTime(shownDuration)}`;
	const fraction = shownDuration > 0 ? Math.min(1, Math.max(0, absolutePosition / shownDuration)) : 0;
	const markerViews = useMemo(
		() =>
			markers.map((marker) => (
				<View
					key={marker.id}
					style={[
						styles.marker,
						{
							left: percentOf(marker.startSeconds, shownDuration),
							width: percentOf(marker.endSeconds - marker.startSeconds, shownDuration),
						},
					]}
				/>
			)),
		[markers, shownDuration],
	);
	return (
		<View style={styles.progressRow}>
			<TvText variant="label" color={tvColors.textPrimary} style={styles.timeStart}>
				{formatTime(absolutePosition)}
			</TvText>
			<View
				accessible
				accessibilityRole="adjustable"
				accessibilityLabel={positionLabel}
				accessibilityValue={{
					min: 0,
					max: Math.round(shownDuration),
					now: Math.round(absolutePosition),
					text: positionLabel,
				}}
				accessibilityActions={SEEK_ACTIONS}
				onAccessibilityAction={(event) => {
					if (event.nativeEvent.actionName === "increment") onSeek(SEEK_STEP_SECONDS);
					if (event.nativeEvent.actionName === "decrement") onSeek(-SEEK_STEP_SECONDS);
				}}
				style={styles.progressHit}
			>
				<View style={[styles.track, { height: focused ? TRACK_FOCUSED_HEIGHT : TRACK_IDLE_HEIGHT }]}>
					{markerViews}
					<View style={[styles.fill, { transform: [{ scaleX: fraction }], transformOrigin: "left center" }]} />
				</View>
				{focused ? <View style={[styles.thumb, { left: percentOf(absolutePosition, shownDuration) }]} /> : null}
			</View>
			<TvText variant="label" color={tvColors.textPrimary} style={styles.timeEnd}>
				{remainingLabel}
			</TvText>
		</View>
	);
}

export interface TvPlayerControlsProps {
	visible: boolean;
	title: string | null;
	episodeLabel: string | null;
	paused: boolean;
	ended: boolean;
	clock: PlaybackClock;
	streamStartTime: number;
	shownDuration: number;
	markers: readonly SkipMarker[];
	showSubtitles: boolean;
	showAudio: boolean;
	hasNext: boolean;
	focusedId: string | null;
	previewSeconds: number | null;
	onActivate: (focusId: string) => void;
	onSeekBy: (deltaSeconds: number) => void;
}

function TitleBlock({ title, episodeLabel }: { title: string | null; episodeLabel: string | null }): ReactNode {
	if (title === null && episodeLabel === null) return null;
	return (
		<View pointerEvents="none" style={styles.titleBlock}>
			{title !== null ? (
				<TvText variant="title" accessibilityRole="header" numberOfLines={1}>
					{title}
				</TvText>
			) : null}
			{episodeLabel !== null ? (
				<TvText variant="body" color={tvColors.textPrimary} numberOfLines={1}>
					{episodeLabel}
				</TvText>
			) : null}
		</View>
	);
}

function EndCard({
	hasNext,
	focusedId,
	onActivate,
}: {
	hasNext: boolean;
	focusedId: string | null;
	onActivate: (focusId: string) => void;
}): ReactNode {
	return (
		<View pointerEvents="box-none" style={styles.endCard}>
			<TvText variant="heading" accessibilityRole="header">
				{hasNext ? t().playerEndedTitle() : t().playerEndedMovie()}
			</TvText>
			<View style={styles.endActions}>
				<TvPlayerPillButton
					primary
					focused={focusedId === TV_FOCUS.endPrimary}
					icon={hasNext ? SkipForward : RotateCcw}
					label={hasNext ? t().playerNextEpisode() : t().playerReplay()}
					onActivate={() => onActivate(TV_FOCUS.endPrimary)}
				/>
				<TvPlayerPillButton
					focused={focusedId === TV_FOCUS.endBack}
					icon={ChevronLeft}
					label={t().goBack()}
					onActivate={() => onActivate(TV_FOCUS.endBack)}
				/>
			</View>
		</View>
	);
}

function PlaybackButtons({
	paused,
	focusedId,
	onActivate,
}: {
	paused: boolean;
	focusedId: string | null;
	onActivate: (focusId: string) => void;
}): ReactNode {
	return (
		<>
			<TvPlayerRoundButton
				primary
				focused={focusedId === TV_FOCUS.play}
				icon={paused ? Play : Pause}
				accessibilityLabel={paused ? t().playerPlayLabel() : t().playerPauseLabel()}
				onActivate={() => onActivate(TV_FOCUS.play)}
			/>
			<TvPlayerRoundButton
				focused={focusedId === TV_FOCUS.seekBack}
				icon={Rewind}
				label={t().playerSeekBack()}
				onActivate={() => onActivate(TV_FOCUS.seekBack)}
			/>
			<TvPlayerRoundButton
				focused={focusedId === TV_FOCUS.seekForward}
				icon={FastForward}
				label={t().playerSeekForward()}
				onActivate={() => onActivate(TV_FOCUS.seekForward)}
			/>
		</>
	);
}

function ButtonRow({
	paused,
	ended,
	showSubtitles,
	showAudio,
	hasNext,
	focusedId,
	onActivate,
}: {
	paused: boolean;
	ended: boolean;
	showSubtitles: boolean;
	showAudio: boolean;
	hasNext: boolean;
	focusedId: string | null;
	onActivate: (focusId: string) => void;
}): ReactNode {
	return (
		<View style={styles.buttonRow}>
			{ended ? null : <PlaybackButtons paused={paused} focusedId={focusedId} onActivate={onActivate} />}
			{showSubtitles ? (
				<TvPlayerRoundButton
					focused={focusedId === TV_FOCUS.subtitles}
					icon={Captions}
					label={t().playerSubtitles()}
					onActivate={() => onActivate(TV_FOCUS.subtitles)}
				/>
			) : null}
			{showAudio ? (
				<TvPlayerRoundButton
					focused={focusedId === TV_FOCUS.audio}
					icon={AudioLines}
					label={t().playerAudio()}
					onActivate={() => onActivate(TV_FOCUS.audio)}
				/>
			) : null}
			{hasNext && !ended ? (
				<TvPlayerRoundButton
					focused={focusedId === TV_FOCUS.nextEpisode}
					icon={SkipForward}
					label={t().playerNextEpisode()}
					onActivate={() => onActivate(TV_FOCUS.nextEpisode)}
				/>
			) : null}
		</View>
	);
}

export function TvPlayerControls({
	visible,
	title,
	episodeLabel,
	paused,
	ended,
	clock,
	streamStartTime,
	shownDuration,
	markers,
	showSubtitles,
	showAudio,
	hasNext,
	focusedId,
	previewSeconds,
	onActivate,
	onSeekBy,
}: TvPlayerControlsProps): ReactNode {
	if (!(visible || ended)) return null;
	return (
		<View
			pointerEvents={visible ? "box-none" : "none"}
			style={[StyleSheet.absoluteFill, visible ? styles.controlsVisible : styles.controlsHidden]}
		>
			<LinearGradient colors={TOP_SCRIM} start={SCRIM_START} end={SCRIM_END} style={styles.topScrim} pointerEvents="none" />
			<LinearGradient colors={BOTTOM_SCRIM} start={SCRIM_START} end={SCRIM_END} style={styles.bottomScrim} pointerEvents="none" />
			<TitleBlock title={title} episodeLabel={episodeLabel} />
			{ended ? <EndCard hasNext={hasNext} focusedId={focusedId} onActivate={onActivate} /> : null}
			<View pointerEvents="box-none" style={styles.bottomBlock}>
				<TvProgressRow
					clock={clock}
					streamStartTime={streamStartTime}
					shownDuration={shownDuration}
					markers={markers}
					focused={focusedId === TV_FOCUS.bar}
					previewSeconds={previewSeconds}
					onSeek={onSeekBy}
				/>
				<ButtonRow
					paused={paused}
					ended={ended}
					showSubtitles={showSubtitles}
					showAudio={showAudio}
					hasNext={hasNext}
					focusedId={focusedId}
					onActivate={onActivate}
				/>
			</View>
		</View>
	);
}

export function TvSeekToast({ store }: { store: SeekToastStore }): ReactNode {
	const toast = useSyncExternalStore(store.subscribe, store.getSnapshot);
	if (toast === null) return null;
	return (
		<View pointerEvents="none" style={styles.toastAnchor}>
			<View style={styles.toast}>
				<TvText variant="heading">{toast.label}</TvText>
				<TvText variant="body" color={tvColors.textPrimary}>
					{toast.time}
				</TvText>
			</View>
		</View>
	);
}
