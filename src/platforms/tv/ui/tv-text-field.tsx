import { useState } from "react";
import { TextInput, type TextInputProps, View } from "react-native";

import { fontFamily } from "@/common/lib/fonts";

import { tvColors, tvFont, tvMetrics, tvSize } from "./tokens";
import { TvText } from "./tv-text";

const FIELD_HEIGHT = tvSize(44);
const IDLE_BORDER = "rgba(255,255,255,0.14)";

export interface TvTextFieldProps extends Omit<TextInputProps, "style"> {
	label?: string;
}

export function TvTextField({ label, accessibilityLabel, onFocus, onBlur, ...props }: TvTextFieldProps) {
	const [focused, setFocused] = useState(false);
	return (
		<View style={{ gap: 8, width: "100%" }}>
			{label !== undefined ? (
				<TvText variant="caption" color={focused ? tvColors.textPrimary : tvColors.textSecondary}>
					{label}
				</TvText>
			) : null}
			<TextInput
				accessibilityLabel={accessibilityLabel ?? label}
				allowFontScaling={false}
				placeholderTextColor={tvColors.textSecondary}
				selectionColor={tvColors.focusFill}
				onFocus={(event) => {
					setFocused(true);
					onFocus?.(event);
				}}
				onBlur={(event) => {
					setFocused(false);
					onBlur?.(event);
				}}
				style={{
					height: FIELD_HEIGHT,
					paddingHorizontal: 16,
					borderRadius: tvMetrics.radius,
					borderWidth: 2,
					borderColor: focused ? tvColors.focusFill : IDLE_BORDER,
					backgroundColor: tvColors.surfaceElevated,
					color: tvColors.textPrimary,
					fontFamily: fontFamily.body,
					fontSize: tvFont.body,
				}}
				{...props}
			/>
		</View>
	);
}
