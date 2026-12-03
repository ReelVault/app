import { type ReactNode, useRef, useState } from "react";
import { type GestureResponderEvent, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { overlay, radius } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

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
		height: TRACK_HEIGHT,
	},
	thumb: {
		position: "absolute",
		width: THUMB_SIZE,
		height: THUMB_SIZE,
		borderRadius: radius.full,
		top: (THUMB_SIZE + HIT_SLOP_VERTICAL * 2 - THUMB_SIZE) / 2 - HIT_SLOP_VERTICAL,
	},
});

interface ScrubberProps {
	value: number;
	max: number;
	style?: StyleProp<ViewStyle>;
	onSeekCommit: (target: number) => void;
	onSeekCancel?: () => void;
}

/** Draggable progress bar (responder props — works on web and native). Reports the committed target value. */
export function Scrubber({ value, max, style, onSeekCommit, onSeekCancel }: ScrubberProps): ReactNode {
	const { colors } = useTheme();
	const trackWidthRef = useRef(0);
	const [dragFraction, setDragFraction] = useState<number | null>(null);

	const fractionFromX = (x: number): number => {
		const trackWidth = trackWidthRef.current;
		if (trackWidth <= 0 || max <= 0) return 0;
		return Math.min(1, Math.max(0, x / trackWidth));
	};

	const grant = (event: GestureResponderEvent): void => {
		setDragFraction(fractionFromX(event.nativeEvent.locationX));
	};

	const move = (event: GestureResponderEvent): void => {
		if (dragFraction === null) return;
		setDragFraction(fractionFromX(event.nativeEvent.locationX));
	};

	const release = (): void => {
		if (dragFraction === null) return;
		onSeekCommit(dragFraction * max);
		setDragFraction(null);
	};

	const terminate = (): void => {
		setDragFraction(null);
		onSeekCancel?.();
	};

	const shownFraction = dragFraction ?? (max > 0 ? Math.min(1, Math.max(0, value / max)) : 0);

	return (
		<View
			style={[styles.container, style]}
			onStartShouldSetResponder={() => true}
			onMoveShouldSetResponder={() => dragFraction !== null}
			onResponderGrant={grant}
			onResponderMove={move}
			onResponderRelease={release}
			onResponderTerminate={terminate}
			onLayout={(event) => {
				trackWidthRef.current = event.nativeEvent.layout.width;
			}}
		>
			<View pointerEvents="none" style={[styles.track, { backgroundColor: colors.border }]}>
				<View style={[styles.fill, { width: `${shownFraction * 100}%`, backgroundColor: colors.accent }]} />
			</View>
			<View
				pointerEvents="none"
				style={[
					styles.thumb,
					{
						left: `${shownFraction * 100}%`,
						marginLeft: -THUMB_SIZE / 2,
						backgroundColor: dragFraction !== null ? colors.accent : overlay.white,
					},
				]}
			/>
		</View>
	);
}
