import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

interface SkeletonProps {
	width?: number | `${number}%`;
	height?: number;
	borderRadius?: number;
	marginTop?: number;
}

const GRID_COLUMNS = ["first", "second", "third"] as const;
const GRID_ROWS = ["upper", "middle", "lower"] as const;

const styles = StyleSheet.create({
	heroWrap: {
		gap: spacing.md,
	},
	heroContent: {
		gap: spacing.md,
		paddingHorizontal: spacing.sm,
	},
	rail: {
		gap: spacing.md,
	},
	railRow: {
		flexDirection: "row",
		gap: spacing.sm,
	},
	railCard: {
		width: 112,
	},
	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.sm,
	},
	gridCard: {
		width: "31%",
	},
});

function Skeleton({ width = "100%", height = 16, borderRadius = radius.sm, marginTop }: SkeletonProps) {
	const { colors } = useTheme();
	const [pulse] = useState(() => new Animated.Value(0));
	useEffect(() => {
		const animation = Animated.loop(
			Animated.timing(pulse, { toValue: 1, duration: 640, easing: Easing.inOut((value) => Easing.quad(value)), useNativeDriver: true }),
		);
		animation.start();
		return () => animation.stop();
	}, [pulse]);
	const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.9] });
	return (
		<Animated.View
			style={[{ width, height, borderRadius, backgroundColor: colors.skeleton, opacity }, marginTop !== undefined && { marginTop }]}
		/>
	);
}

export function SkeletonHero(): ReactNode {
	return (
		<View style={styles.heroWrap}>
			<Skeleton height={210} borderRadius={radius.lg} />
			<View style={styles.heroContent}>
				<Skeleton width="60%" height={22} />
				<Skeleton width={160} height={44} borderRadius={radius.md} />
			</View>
		</View>
	);
}

export function SkeletonRail(): ReactNode {
	return (
		<View style={styles.rail}>
			<Skeleton width={140} height={18} />
			<View style={styles.railRow}>
				{[0, 1, 2].map((index) => (
					<View key={index} style={styles.railCard}>
						<Skeleton width={112} height={168} />
						<Skeleton width={90} height={12} marginTop={spacing.sm} />
					</View>
				))}
			</View>
		</View>
	);
}

export function SkeletonGrid({ rows = 3 }: { rows?: number }): ReactNode {
	return (
		<View style={styles.grid}>
			{Array.from({ length: rows }, (_, index) => GRID_ROWS[index]).flatMap((row) =>
				GRID_COLUMNS.map((column) => (
					<View key={`${row}-${column}`} style={styles.gridCard}>
						<Skeleton width="100%" height={168} />
						<Skeleton width="70%" height={12} marginTop={spacing.sm} />
					</View>
				)),
			)}
		</View>
	);
}
