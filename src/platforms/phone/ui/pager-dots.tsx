import { StyleSheet } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { Row } from "@/platforms/phone/ui/row";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";

import { AppPressable } from "./app-pressable";

const styles = StyleSheet.create({
	row: {
		marginTop: spacing.md,
	},
	dot: {
		width: 22,
		height: spacing.sm,
		borderRadius: radius.full,
		borderWidth: layout.hairline,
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
		<Row gap="sm" align="center" justify="center" style={styles.row}>
			{Array.from({ length: count }, (_, index) => {
				const active = index === activeIndex;
				return (
					<AppPressable
						key={labelFor(index)}
						accessibilityRole="button"
						accessibilityLabel={labelFor(index)}
						accessibilityState={{ selected: active }}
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
		</Row>
	);
}
