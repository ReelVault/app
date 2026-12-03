import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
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
		gap: spacing.lg,
	},
});

export function AuthLayout({ children }: { children: ReactNode }) {
	const { colors } = useTheme();
	return <View style={[styles.container, { backgroundColor: colors.background }]}>{children}</View>;
}
