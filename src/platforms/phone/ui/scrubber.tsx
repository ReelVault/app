import type { ReactNode } from "react";
import { type AccessibilityActionEvent, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { radius } from "@/platforms/phone/ui/tokens";

const TRACK_HEIGHT = 4;
const THUMB_SIZE = 16;
const HIT_SLOP_VERTICAL = 22;

const styles = StyleSheet.create({
	container: {
		flex: 1,
		height: THUMB_SIZE + HIT_SLOP_VERTICAL * 2,
		justifyContent: "center",
	},
	track: {
		height: TRACK_HEIGHT,
		borderRadius: radius.full,
		overflow: "hidden",
	},
	fill: {
		width: "100%",
		height: TRACK_HEIGHT,
		transformOrigin: "left center",
	},
	thumb: {
		position: "absolute",
		width: THUMB_SIZE,
		height: THUMB_SIZE,
		borderRadius: radius.full,
		top: HIT_SLOP_VERTICAL,
		marginLeft: -THUMB_SIZE / 2,
	},
});

interface ScrubberProps {
	value: number;
	max: number;
	style?: StyleProp<ViewStyle>;
	onSeekCommit: (target: number) => void;
	onSeekCancel?: () => void;
	onScrubStart?: () => void;
	onScrubEnd?: () => void;
	accessibilityLabel?: string;
	onAccessibilityIncrement?: () => void;
	onAccessibilityDecrement?: () => void;
}

function clampFraction(x: number, trackWidth: number, max: number): number {
	"worklet";
	if (trackWidth <= 0 || max <= 0) return 0;
	return Math.min(1, Math.max(0, x / trackWidth));
}

function shownFraction(dragging: boolean, dragFraction: number, value: number, max: number): number {
	"worklet";
	if (dragging) return dragFraction;
	if (max <= 0) return 0;
	return Math.min(1, Math.max(0, value / max));
}

/** Draggable progress bar. Tracks the finger on the UI thread and reports the committed target value. */
export function Scrubber({
	value,
	max,
	style,
	onSeekCommit,
	onSeekCancel,
	onScrubStart,
	onScrubEnd,
	accessibilityLabel,
	onAccessibilityIncrement,
	onAccessibilityDecrement,
}: ScrubberProps): ReactNode {
	const { colors } = useTheme();
	const trackWidth = useSharedValue(0);
	const dragFraction = useSharedValue(0);
	const dragging = useSharedValue(false);

	const panGesture = usePanGesture({
		minDistance: 0,
		onBegin: (event) => {
			"worklet";
			dragging.value = true;
			dragFraction.value = clampFraction(event.x, trackWidth.value, max);
			if (onScrubStart) scheduleOnRN(onScrubStart);
		},
		onUpdate: (event) => {
			"worklet";
			if (!dragging.value) return;
			dragFraction.value = clampFraction(event.x, trackWidth.value, max);
		},
		onDeactivate: () => {
			"worklet";
			if (!dragging.value) return;
			dragging.value = false;
			scheduleOnRN(onSeekCommit, dragFraction.value * max);
			if (onScrubEnd) scheduleOnRN(onScrubEnd);
		},
		onFinalize: (event) => {
			"worklet";
			if (!dragging.value) return;
			dragging.value = false;
			if (event.canceled && onSeekCancel) scheduleOnRN(onSeekCancel);
			if (onScrubEnd) scheduleOnRN(onScrubEnd);
		},
	});

	const fillStyle = useAnimatedStyle(() => ({
		transform: [{ scaleX: shownFraction(dragging.value, dragFraction.value, value, max) }],
	}));

	const thumbStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: shownFraction(dragging.value, dragFraction.value, value, max) * trackWidth.value }],
		backgroundColor: dragging.value ? colors.accent : overlay.white,
	}));

	const clampedValue = max > 0 ? Math.min(Math.max(0, value), max) : 0;
	const accessibilityActions = [
		...(onAccessibilityIncrement ? [{ name: "increment" as const }] : []),
		...(onAccessibilityDecrement ? [{ name: "decrement" as const }] : []),
	];
	const handleAccessibilityAction = (event: AccessibilityActionEvent): void => {
		if (event.nativeEvent.actionName === "increment") onAccessibilityIncrement?.();
		if (event.nativeEvent.actionName === "decrement") onAccessibilityDecrement?.();
	};

	return (
		<GestureDetector gesture={panGesture}>
			<View
				style={[styles.container, style]}
				onLayout={(event) => {
					trackWidth.set(event.nativeEvent.layout.width);
				}}
				{...(accessibilityLabel !== undefined
					? {
							accessible: true,
							accessibilityLabel,
							accessibilityRole: "adjustable" as const,
							accessibilityValue: { min: 0, max, now: clampedValue },
							accessibilityActions,
							onAccessibilityAction: handleAccessibilityAction,
						}
					: {})}
			>
				<View pointerEvents="none" style={[styles.track, { backgroundColor: colors.border }]}>
					<Animated.View style={[styles.fill, { backgroundColor: colors.accent }, fillStyle]} />
				</View>
				<Animated.View pointerEvents="none" style={[styles.thumb, thumbStyle]} />
			</View>
		</GestureDetector>
	);
}
