import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { layout, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { Stack } from "@/common/ui/stack";

const styles = StyleSheet.create({
	container: {
		flex: 1,
		width: "100%",
		maxWidth: layout.formWidth,
		alignSelf: "center",
		paddingTop: spacing.xxl,
	},
});

export function AuthLayout({ children }: { children: ReactNode }) {
	const { colors } = useTheme();
	return (
		<Stack gap="lg" style={[styles.container, { backgroundColor: colors.background }]}>
			{children}
		</Stack>
	);
}
