import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/platforms/phone/ui/app-text";
import { layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	label: {
		marginBottom: spacing.xs,
		fontSize: typography.label,
	},
	input: {
		minHeight: layout.inputHeight,
		borderRadius: radius.full,
		borderWidth: layout.borderStrong,
		paddingHorizontal: spacing.lg,
		paddingVertical: spacing.sm,
		fontSize: typography.body,
	},
});

interface AppTextInputProps extends TextInputProps {
	label?: string;
}

export function AppTextInput({ label, accessibilityLabel, style, ...props }: AppTextInputProps) {
	const { colors } = useTheme();
	return (
		<View>
			{label ? (
				<AppText variant="label" style={styles.label}>
					{label}
				</AppText>
			) : null}
			<TextInput
				accessibilityLabel={accessibilityLabel ?? label}
				style={[styles.input, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary }, style]}
				placeholderTextColor={colors.textMuted}
				{...props}
			/>
		</View>
	);
}
