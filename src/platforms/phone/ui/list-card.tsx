import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { layout, radius, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { rowStyle } from "@/common/ui/row-style";
import { Stack } from "@/common/ui/stack";
import { AppPressable } from "./app-pressable";

const styles = StyleSheet.create({
	card: {
		...rowStyle({ gap: "md", align: "center" }),
		minHeight: layout.touchTarget,
		padding: spacing.lg,
		borderRadius: radius.lg,
	},
	tile: {
		width: layout.touchTarget,
		height: layout.touchTarget,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
	},
	text: {
		flex: 1,
	},
});

interface ListCardProps {
	title: string;
	subtitle?: string;
	leading?: ReactNode;
	onPress: () => void;
}

export function ListCard({ title, subtitle, leading, onPress }: ListCardProps) {
	const { colors } = useTheme();
	return (
		<AppPressable style={[styles.card, { backgroundColor: colors.surface }]} onPress={onPress}>
			{leading ? <View style={[styles.tile, { backgroundColor: colors.surfaceElevated }]}>{leading}</View> : null}
			<Stack gap="xs" style={styles.text}>
				<AppText variant="body">{title}</AppText>
				{subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
			</Stack>
		</AppPressable>
	);
}
