import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppPressable } from "./app-pressable";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	group: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.sm,
	},
	chip: {
		minHeight: layout.touchTarget,
		paddingHorizontal: spacing.lg,
		borderRadius: radius.full,
		borderWidth: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.sm,
	},
});

interface ChipProps {
	label: string;
	detail?: string;
	icon?: ReactNode;
	selected?: boolean;
	onPress: () => void;
}

export function ChipGroup({ children }: { children: ReactNode }) {
	return <View style={styles.group}>{children}</View>;
}

export function Chip({ label, detail, icon, selected = false, onPress }: ChipProps) {
	const { colors } = useTheme();
	const textColor = selected ? colors.onAccent : colors.textPrimary;
	return (
		<AppPressable
			style={[
				styles.chip,
				{
					backgroundColor: selected ? colors.accent : colors.surfaceElevated,
					borderColor: selected ? colors.accent : colors.border,
				},
			]}
			onPress={onPress}
			accessibilityLabel={detail ? `${label}, ${detail}` : label}
			accessibilityState={{ selected }}
		>
			{icon}
			<View>
				<AppText variant="label" color={textColor}>
					{label}
				</AppText>
				{detail ? (
					<AppText variant="caption" numberOfLines={1}>
						{detail}
					</AppText>
				) : null}
			</View>
		</AppPressable>
	);
}
