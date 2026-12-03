import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { radius, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	label: {
		marginBottom: spacing.xs,
		fontSize: typography.label,
	},
	input: {
		height: 52,
		borderRadius: radius.full,
		borderWidth: 1.5,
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
