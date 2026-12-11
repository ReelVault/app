import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { layout, radius, spacing, typography } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";

const styles = StyleSheet.create({
	label: {
		marginBottom: spacing.xs,
		fontSize: typography.label,
	},
	input: {
		height: layout.inputHeight,
		borderRadius: radius.full,
		borderWidth: layout.borderStrong,
		paddingHorizontal: spacing.lg,
		fontSize: typography.body,
	},
});

interface AppTextInputProps extends TextInputProps {
	label?: string;
}

export function AppTextInput({ label, style, ...props }: AppTextInputProps) {
	const { colors } = useTheme();
	return (
		<View>
			{label ? (
				<AppText variant="label" style={styles.label}>
					{label}
				</AppText>
			) : null}
			<TextInput
				style={[styles.input, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary }, style]}
				placeholderTextColor={colors.textMuted}
				{...props}
			/>
		</View>
	);
}
