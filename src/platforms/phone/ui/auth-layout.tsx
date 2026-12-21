import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { Stack } from "@/platforms/phone/ui/stack";
import { layout, spacing } from "@/platforms/phone/ui/tokens";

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
