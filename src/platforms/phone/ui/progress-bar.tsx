import { StyleSheet, View } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { radius } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	track: {
		width: "100%",
		borderRadius: radius.full,
		overflow: "hidden",
	},
	fill: {
		borderRadius: radius.full,
	},
});

interface ProgressBarProps {
	percent: number;
	height?: number;
}

export function ProgressBar({ percent, height = 4 }: ProgressBarProps) {
	const { colors } = useTheme();
	const clamped = Math.min(100, Math.max(0, percent));
	return (
		<View style={[styles.track, { height, backgroundColor: colors.border }]}>
			<View style={[styles.fill, { height, width: `${clamped}%`, backgroundColor: colors.accent }]} />
		</View>
	);
}
