import { ActivityIndicator, type PressableProps, type StyleProp, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { fontFamily } from "@/lib/fonts";
import { layout, radius, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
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
		minHeight: layout.touchTarget,
		borderRadius: radius.full,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: spacing.xl,
		borderWidth: 1.5,
		flexDirection: "row",
		gap: spacing.sm,
	},
	disabled: {
		opacity: 0.45,
	},
	content: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.sm,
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
				<View style={styles.content}>
					{icon}
					<Text style={[styles.label, { color: palette.text }]} numberOfLines={1}>
						{label}
					</Text>
				</View>
			)}
		</AppPressable>
	);
}
