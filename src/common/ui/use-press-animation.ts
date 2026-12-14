import { useCallback, useEffect } from "react";
import { Animated, useAnimatedValue } from "react-native";

const PRESS_IN_MS = 70;
const PRESS_OUT_MS = 160;

export function usePressAnimation(pressedScale: number) {
	const scale = useAnimatedValue(1);

	useEffect(() => () => scale.stopAnimation(), [scale]);

	const shrink = useCallback(
		() => Animated.timing(scale, { toValue: pressedScale, duration: PRESS_IN_MS, useNativeDriver: true }),
		[scale, pressedScale],
	);
	const restore = useCallback(() => Animated.timing(scale, { toValue: 1, duration: PRESS_OUT_MS, useNativeDriver: true }), [scale]);

	const pressIn = useCallback(() => shrink().start(), [shrink]);
	const pressOut = useCallback(() => restore().start(), [restore]);
	// For the TV remote: the OK key reports only the finished press, so the whole dip is played at once.
	const pulse = useCallback((onDone?: () => void) => Animated.sequence([shrink(), restore()]).start(onDone), [shrink, restore]);

	return { scale, pressIn, pressOut, pulse };
}
