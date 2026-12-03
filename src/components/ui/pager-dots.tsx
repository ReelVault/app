import { StyleSheet, View } from "react-native";
import { radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppPressable } from "./app-pressable";

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.sm,
		marginTop: spacing.md,
	},
	dot: {
		width: 22,
		height: 8,
		borderRadius: radius.full,
		borderWidth: 1,
	},
	dotActive: {
		width: 24,
	},
});

interface PagerDotsProps {
	count: number;
	activeIndex: number;
	labelFor: (index: number) => string;
	onPress: (index: number) => void;
}

export function PagerDots({ count, activeIndex, labelFor, onPress }: PagerDotsProps) {
	const { colors } = useTheme();
	return (
		<View style={styles.row}>
			{Array.from({ length: count }, (_, index) => {
				const active = index === activeIndex;
				return (
					<AppPressable
						key={labelFor(index)}
						accessibilityRole="button"
						accessibilityLabel={labelFor(index)}
						hitSlop={8}
						onPress={() => onPress(index)}
						style={[
							styles.dot,
							active && styles.dotActive,
							{ borderColor: active ? colors.accent : colors.textMuted, backgroundColor: active ? colors.accent : "transparent" },
						]}
					/>
				);
			})}
		</View>
	);
}
