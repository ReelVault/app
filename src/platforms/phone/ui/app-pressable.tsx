import { useState } from "react";
import { Animated, Pressable, type PressableProps, type PressableStateCallbackType, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { usePressAnimation } from "@/common/ui/use-press-animation";
import { layout } from "@/platforms/phone/ui/tokens";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableStyle = StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);

export interface AppPressableProps extends Omit<PressableProps, "style"> {
	style?: PressableStyle;
	pressedOpacity?: number;
	/** 1 keeps the view still: full-screen tap layers and backdrops. */
	pressedScale?: number;
}

export function AppPressable({
	style,
	pressedOpacity = 0.7,
	pressedScale = 0.95,
	onPressIn,
	onPressOut,
	onFocus,
	onBlur,
	accessibilityRole = "button",
	...props
}: AppPressableProps) {
	const { colors } = useTheme();
	const [focused, setFocused] = useState(false);
	const [pressed, setPressed] = useState(false);
	const { scale, pressIn, pressOut } = usePressAnimation(pressedScale);
	const focusRing = focused && { outlineColor: colors.accent, outlineWidth: layout.focusRing, outlineOffset: layout.focusRing };
	return (
		<AnimatedPressable
			style={[
				typeof style === "function" ? style({ pressed }) : style,
				typeof style !== "function" && pressed && { opacity: pressedOpacity },
				focusRing,
				pressedScale !== 1 && { transform: [{ scale }] },
			]}
			onPressIn={(event) => {
				setPressed(true);
				pressIn();
				onPressIn?.(event);
			}}
			onPressOut={(event) => {
				setPressed(false);
				pressOut();
				onPressOut?.(event);
			}}
			onFocus={(event) => {
				setFocused(true);
				onFocus?.(event);
			}}
			onBlur={(event) => {
				setFocused(false);
				onBlur?.(event);
			}}
			accessibilityRole={accessibilityRole}
			{...props}
		/>
	);
}
