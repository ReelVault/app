import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { Stack } from "@/components/ui/stack";
import { layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	container: {
		flex: 1,
		width: "100%",
		maxWidth: layout.formWidth,
		alignSelf: "center",
		paddingHorizontal: layout.screenX,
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
