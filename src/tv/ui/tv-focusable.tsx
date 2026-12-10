import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Animated, Pressable, type PressableProps, type StyleProp, useAnimatedValue, type ViewStyle } from "react-native";
import { tvColors, tvMetrics } from "./tv-theme";

export interface TvFocusableProps extends Omit<PressableProps, "style" | "children"> {
	children: ReactNode | ((state: { focused: boolean }) => ReactNode);
	style?: StyleProp<ViewStyle>;
	focusedStyle?: StyleProp<ViewStyle>;
	scale?: number;
	ring?: boolean;
	borderRadius?: number;
}

export function TvFocusable({
	children,
	style,
	focusedStyle,
	scale = tvMetrics.focusScale,
	ring = true,
	borderRadius = tvMetrics.radius,
	onFocus,
	onBlur,
	accessibilityRole = "button",
	...props
}: TvFocusableProps) {
	const [focused, setFocused] = useState(false);
	const progress = useAnimatedValue(0);

	useEffect(() => {
		Animated.timing(progress, { toValue: focused ? 1 : 0, duration: 140, useNativeDriver: true }).start();
	}, [focused, progress]);

	const handleFocus = useCallback<NonNullable<PressableProps["onFocus"]>>(
		(event) => {
			setFocused(true);
			onFocus?.(event);
		},
		[onFocus],
	);
	const handleBlur = useCallback<NonNullable<PressableProps["onBlur"]>>(
		(event) => {
			setFocused(false);
			onBlur?.(event);
		},
		[onBlur],
	);

	const scaleValue = progress.interpolate({ inputRange: [0, 1], outputRange: [1, scale] });

	return (
		<Pressable accessibilityRole={accessibilityRole} onFocus={handleFocus} onBlur={handleBlur} {...props}>
			<Animated.View style={[{ borderRadius, transform: [{ scale: scaleValue }] }, style, focused && focusedStyle]}>
				{typeof children === "function" ? children({ focused }) : children}
				{ring && (
					<Animated.View
						pointerEvents="none"
						style={{
							position: "absolute",
							top: 0,
							left: 0,
							right: 0,
							bottom: 0,
							borderRadius,
							borderWidth: tvMetrics.focusBorder,
							borderColor: tvColors.focusFill,
							opacity: progress,
						}}
					/>
				)}
			</Animated.View>
		</Pressable>
	);
}
