import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, type PressableProps, type StyleProp, useAnimatedValue, type ViewStyle } from "react-native";
import { usePressAnimation } from "@/common/ui/use-press-animation";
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
	onPress,
	accessibilityRole = "button",
	accessibilityState,
	...props
}: TvFocusableProps) {
	const [focused, setFocused] = useState(false);
	const [pressing, setPressing] = useState(false);
	const { scale: pressScale, pulse } = usePressAnimation(0.93);
	const progress = useAnimatedValue(0);
	const animationRef = useRef<Animated.CompositeAnimation | null>(null);
	const isFirstEffectRunRef = useRef(true);
	// Only re-render on focus when a consumer actually reads the focused boolean; ring/scale run on the native driver either way.
	const trackFocusedState = typeof children === "function" || focusedStyle !== undefined || disabled !== undefined;
	// Android drops focus from a view that turns disabled, which throws the remote elsewhere while an action
	// is pending. So a focused control stays enabled and only ignores presses until focus moves on.
	const nativeDisabled = disabled === true && !focused;
	// The screen reader state follows the logical disabled flag even while focus keeps the native control enabled.
	const mergedAccessibilityState = disabled === undefined ? accessibilityState : { ...accessibilityState, disabled };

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
		const animation = isFirstRun ? null : startAnimation(focused ? 1 : 0);
		return () => animation?.stop();
	}, [focused, startAnimation]);

	// Animations started from handleFocus are not owned by the effect above; stop them on unmount.
	useEffect(() => {
		return () => animationRef.current?.stop();
	}, []);

	const handleFocus = useCallback<NonNullable<PressableProps["onFocus"]>>(
		(event) => {
			if (trackFocusedState) {
				setFocused(true);
			} else {
				startAnimation(1);
			}
			onFocus?.(event);
		},
		[onFocus, startAnimation, trackFocusedState],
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

	const handlePress = useCallback<NonNullable<PressableProps["onPress"]>>(
		(event) => {
			setPressing(true);
			pulse(() => setPressing(false));
			onPress?.(event);
		},
		[onPress, pulse],
	);
	const transform = [...(scale === 1 ? [] : [{ scale: scaleValue }]), ...(pressing ? [{ scale: pressScale }] : [])];

	// scale={1} must not attach an identity transform: it would still push the poster subtree through the transform pipeline every frame the ring fades.
	return (
		<Pressable
			accessibilityRole={accessibilityRole}
			disabled={nativeDisabled}
			focusable={focusable ?? !nativeDisabled}
			onFocus={handleFocus}
			onBlur={handleBlur}
			{...props}
			accessibilityState={mergedAccessibilityState}
			onPress={disabled ? undefined : handlePress}
		>
			<Animated.View style={[{ borderRadius, ...(transform.length === 0 ? null : { transform }) }, style, focused && focusedStyle]}>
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
