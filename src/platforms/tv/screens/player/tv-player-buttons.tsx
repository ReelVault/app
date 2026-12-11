import type { LucideIcon } from "lucide-react-native";
import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const ROUND_SIZE = 64;
const ROUND_ICON_SIZE = 28;
const ROUND_LABEL_WIDTH = 128;
const PILL_HEIGHT = 48;
const PILL_ICON_SIZE = 20;
const IDLE_FILL = "rgba(255,255,255,0.14)";
const FOCUS_SCALE = 1.08;

const styles = StyleSheet.create({
	roundColumn: {
		alignItems: "center",
		gap: 6,
	},
	round: {
		width: ROUND_SIZE,
		height: ROUND_SIZE,
		borderRadius: ROUND_SIZE / 2,
		alignItems: "center",
		justifyContent: "center",
	},
	roundLabel: {
		width: ROUND_LABEL_WIDTH,
		textAlign: "center",
	},
	pill: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		height: PILL_HEIGHT,
		paddingHorizontal: 22,
		borderRadius: tvMetrics.radiusLg * 2,
	},
});

function fillFor(focused: boolean, primary: boolean): string {
	if (focused) return tvColors.focusFill;
	return primary ? tvColors.accent : IDLE_FILL;
}

function ink(focused: boolean, primary: boolean): string {
	return focused || primary ? tvColors.focusText : tvColors.textPrimary;
}

export interface TvPlayerRoundButtonProps {
	icon: LucideIcon;
	label?: string;
	focused: boolean;
	primary?: boolean;
}

export interface TvPlayerPillButtonProps {
	icon: LucideIcon;
	label: string;
	focused: boolean;
	primary?: boolean;
}

export const TvPlayerRoundButton = memo(function TvPlayerRoundButton({
	icon: Icon,
	label,
	focused,
	primary = false,
}: TvPlayerRoundButtonProps): ReactNode {
	return (
		<View style={styles.roundColumn}>
			<View style={[styles.round, { backgroundColor: fillFor(focused, primary), transform: [{ scale: focused ? FOCUS_SCALE : 1 }] }]}>
				<Icon size={ROUND_ICON_SIZE} color={ink(focused, primary)} />
			</View>
			{label !== undefined ? (
				<TvText variant="label" numberOfLines={1} style={styles.roundLabel}>
					{label}
				</TvText>
			) : null}
		</View>
	);
});

export const TvPlayerPillButton = memo(function TvPlayerPillButton({
	icon: Icon,
	label,
	focused,
	primary = false,
}: TvPlayerPillButtonProps): ReactNode {
	return (
		<View style={[styles.pill, { backgroundColor: fillFor(focused, primary), transform: [{ scale: focused ? FOCUS_SCALE : 1 }] }]}>
			<Icon size={PILL_ICON_SIZE} color={ink(focused, primary)} />
			<TvText variant="label" color={ink(focused, primary)}>
				{label}
			</TvText>
		</View>
	);
});
