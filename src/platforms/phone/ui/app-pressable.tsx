import { useState } from "react";
import { Pressable, type PressableProps, type PressableStateCallbackType, type StyleProp, type ViewStyle } from "react-native";
import { layout } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";

type PressableStyle = StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);

export interface AppPressableProps extends Omit<PressableProps, "style"> {
	style?: PressableStyle;
	pressedOpacity?: number;
}

export function AppPressable({ style, pressedOpacity = 0.8, onFocus, onBlur, accessibilityRole = "button", ...props }: AppPressableProps) {
	const { colors } = useTheme();
	const [focused, setFocused] = useState(false);
	const focusRing = focused && { outlineColor: colors.accent, outlineWidth: layout.focusRing, outlineOffset: layout.focusRing };
	return (
		<Pressable
			android_ripple={{ color: colors.border }}
			style={(state) => [
				typeof style === "function" ? style(state) : style,
				typeof style !== "function" && state.pressed && { opacity: pressedOpacity },
				focusRing,
			]}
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
