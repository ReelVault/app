import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { t } from "@/common/i18n/messages";
import { fontFamily } from "@/common/lib/fonts";
import { darkColors } from "@/common/lib/theme";

const styles = StyleSheet.create({
	container: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 16,
		padding: 32,
		backgroundColor: darkColors.background,
	},
	title: {
		color: darkColors.textPrimary,
		fontFamily: fontFamily.heading,
		fontSize: 22,
		textAlign: "center",
	},
	message: {
		maxWidth: 480,
		color: darkColors.textMuted,
		fontFamily: fontFamily.body,
		fontSize: 16,
		lineHeight: 22,
		textAlign: "center",
	},
	code: {
		color: darkColors.textMuted,
		fontFamily: fontFamily.body,
		fontSize: 13,
	},
	button: {
		minHeight: 44,
		justifyContent: "center",
		paddingHorizontal: 24,
		borderWidth: 1.5,
		borderRadius: 999,
		borderColor: darkColors.accent,
	},
	buttonLabel: {
		color: darkColors.textPrimary,
		fontFamily: fontFamily.button,
		fontSize: 16,
	},
});

export interface RootErrorFallbackProps {
	title?: string;
	message?: string;
	code?: string;
	retryLabel?: string;
	onRetry?: () => void;
}

export function RootErrorFallback({ title, message, code, retryLabel, onRetry }: RootErrorFallbackProps): ReactNode {
	const label = retryLabel ?? t().retryButton();
	return (
		<View style={styles.container}>
			<Text accessibilityRole="header" style={styles.title}>
				{title ?? t().errorGeneric()}
			</Text>
			<Text style={styles.message}>{message ?? t().appErrorMessage()}</Text>
			{code !== undefined ? (
				<Text selectable style={styles.code}>
					{t().appErrorCode(code)}
				</Text>
			) : null}
			{onRetry !== undefined ? (
				<Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.button} onPress={onRetry}>
					<Text style={styles.buttonLabel}>{label}</Text>
				</Pressable>
			) : null}
		</View>
	);
}
