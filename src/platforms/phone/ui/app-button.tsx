import { ActivityIndicator, type PressableProps, type StyleProp, StyleSheet, Text, type ViewStyle } from "react-native";

import { fontFamily } from "@/common/lib/fonts";
import { useTheme } from "@/common/lib/theme-context";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

import { AppPressable } from "./app-pressable";

type ButtonVariant = "primary" | "ghost" | "tonal" | "danger";

interface AppButtonProps extends Omit<PressableProps, "style"> {
	label: string;
	loading?: boolean;
	variant?: ButtonVariant;
	icon?: React.ReactNode;
	style?: StyleProp<ViewStyle>;
}

const styles = StyleSheet.create({
	base: {
		...rowStyle({ gap: "sm", align: "center", justify: "center" }),
		minHeight: layout.touchTarget,
		borderRadius: radius.full,
		paddingHorizontal: spacing.xl,
		borderWidth: layout.borderStrong,
	},
	disabled: {
		opacity: 0.45,
	},
	label: {
		fontSize: typography.body,
		fontFamily: fontFamily.button,
	},
});

export function AppButton({ label, loading = false, variant = "primary", disabled, style, icon, ...props }: AppButtonProps) {
	const { colors } = useTheme();
	const isDisabled = (disabled ?? false) || loading;
	const palette = {
		primary: { background: "transparent", text: colors.textPrimary, border: colors.accent },
		ghost: { background: "transparent", text: colors.textPrimary, border: colors.border },
		tonal: { background: colors.surfaceElevated, text: colors.textPrimary, border: "transparent" },
		danger: { background: colors.danger, text: colors.onDanger, border: colors.danger },
	}[variant];

	return (
		<AppPressable
			disabled={isDisabled}
			style={[styles.base, { backgroundColor: palette.background, borderColor: palette.border }, isDisabled && styles.disabled, style]}
			accessibilityLabel={label}
			accessibilityState={{ disabled: isDisabled, busy: loading }}
			{...props}
		>
			{loading ? (
				<ActivityIndicator color={palette.text} />
			) : (
				<Row gap="sm" align="center" justify="center">
					{icon}
					<Text style={[styles.label, { color: palette.text }]} numberOfLines={1}>
						{label}
					</Text>
				</Row>
			)}
		</AppPressable>
	);
}
