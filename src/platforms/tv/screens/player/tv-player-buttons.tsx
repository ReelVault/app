import type { LucideIcon } from "lucide-react-native";
import { memo, type ReactNode } from "react";
import { type AccessibilityActionEvent, Animated, StyleSheet, View } from "react-native";
import { usePressAnimation } from "@/common/ui/use-press-animation";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { useTvRemoteKeys } from "./use-tv-player-input";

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

const ACTIVATE_ACTIONS = [{ name: "activate" }];

function handleActivation(onActivate: () => void) {
	return (event: AccessibilityActionEvent): void => {
		if (event.nativeEvent.actionName === "activate") onActivate();
	};
}

// The player moves a virtual focus, so these buttons listen for the OK key themselves.
function useSelectPulse(focused: boolean): Animated.Value {
	const { scale, pulse } = usePressAnimation(0.9);
	useTvRemoteKeys((eventType) => {
		if (focused && eventType === "select") pulse();
	});
	return scale;
}

export interface TvPlayerRoundButtonProps {
	icon: LucideIcon;
	label?: string;
	accessibilityLabel?: string;
	focused: boolean;
	primary?: boolean;
	onActivate: () => void;
}

export interface TvPlayerPillButtonProps {
	icon: LucideIcon;
	label: string;
	focused: boolean;
	primary?: boolean;
	onActivate: () => void;
}

export const TvPlayerRoundButton = memo(function TvPlayerRoundButton({
	icon: Icon,
	label,
	accessibilityLabel,
	focused,
	primary = false,
	onActivate,
}: TvPlayerRoundButtonProps): ReactNode {
	const pressScale = useSelectPulse(focused);
	return (
		<View
			accessible
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel ?? label}
			accessibilityState={{ selected: focused }}
			accessibilityActions={ACTIVATE_ACTIONS}
			onAccessibilityAction={handleActivation(onActivate)}
			style={styles.roundColumn}
		>
			<Animated.View
				style={[
					styles.round,
					{ backgroundColor: fillFor(focused, primary), transform: [{ scale: focused ? FOCUS_SCALE : 1 }, { scale: pressScale }] },
				]}
			>
				<Icon size={ROUND_ICON_SIZE} color={ink(focused, primary)} />
			</Animated.View>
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
	onActivate,
}: TvPlayerPillButtonProps): ReactNode {
	const pressScale = useSelectPulse(focused);
	return (
		<Animated.View
			accessible
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ selected: focused }}
			accessibilityActions={ACTIVATE_ACTIONS}
			onAccessibilityAction={handleActivation(onActivate)}
			style={[
				styles.pill,
				{ backgroundColor: fillFor(focused, primary), transform: [{ scale: focused ? FOCUS_SCALE : 1 }, { scale: pressScale }] },
			]}
		>
			<Icon size={PILL_ICON_SIZE} color={ink(focused, primary)} />
			<TvText variant="label" color={ink(focused, primary)}>
				{label}
			</TvText>
		</Animated.View>
	);
});
