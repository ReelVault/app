import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
	disabled,
	focusable,
	onFocus,
	onBlur,
	accessibilityRole = "button",
	...props
}: TvFocusableProps) {
	const [focused, setFocused] = useState(false);
	const progress = useAnimatedValue(0);
	const animationRef = useRef<Animated.CompositeAnimation | null>(null);
	const isFirstEffectRunRef = useRef(true);
	// Only re-render on focus when a consumer actually reads the focused boolean; ring/scale run on the native driver either way.
	const trackFocusedState = typeof children === "function" || focusedStyle !== undefined;
	// A control disabled while focused stops showing as focused (the animation effect below follows this).
	const shownFocused = focused && !disabled;

	const startAnimation = useCallback(
		(toValue: number) => {
			animationRef.current?.stop();
			const animation = Animated.timing(progress, { toValue, duration: 140, useNativeDriver: true });
			animationRef.current = animation;
			animation.start();
			return animation;
		},
		[progress],
	);

	useEffect(() => {
		const isFirstRun = isFirstEffectRunRef.current;
		isFirstEffectRunRef.current = false;
		const animation = isFirstRun ? null : startAnimation(shownFocused ? 1 : 0);
		return () => animation?.stop();
	}, [shownFocused, startAnimation]);

	// Animations started from handleFocus are not owned by the effect above; stop them on unmount.
	useEffect(() => {
		return () => animationRef.current?.stop();
	}, []);

	const handleFocus = useCallback<NonNullable<PressableProps["onFocus"]>>(
		(event) => {
			if (disabled) return;
			if (trackFocusedState) {
				setFocused(true);
			} else {
				startAnimation(1);
			}
			onFocus?.(event);
		},
		[disabled, onFocus, startAnimation, trackFocusedState],
	);
	const handleBlur = useCallback<NonNullable<PressableProps["onBlur"]>>(
		(event) => {
			if (trackFocusedState) {
				setFocused(false);
			} else {
				startAnimation(0);
			}
			onBlur?.(event);
		},
		[onBlur, startAnimation, trackFocusedState],
	);

	const scaleValue = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [1, scale] }), [progress, scale]);

	// scale={1} must not attach an identity transform: it would still push the poster subtree through the transform pipeline every frame the ring fades.
	return (
		<Pressable
			accessibilityRole={accessibilityRole}
			disabled={disabled}
			focusable={focusable ?? !disabled}
			onFocus={handleFocus}
			onBlur={handleBlur}
			{...props}
		>
			<Animated.View
				style={[{ borderRadius, ...(scale === 1 ? null : { transform: [{ scale: scaleValue }] }) }, style, shownFocused && focusedStyle]}
			>
				{typeof children === "function" ? children({ focused: shownFocused }) : children}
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
