import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";

import { tvColors, tvMetrics, tvSize } from "./tokens";
import { TvFocusable, type TvFocusableProps } from "./tv-focusable";
import { TvText } from "./tv-text";

const TRACK_WIDTH = tvSize(52);
const TRACK_HEIGHT = tvSize(30);
const KNOB_SIZE = tvSize(24);
const KNOB_INSET = tvSize(3);
const TRACK_IDLE = "rgba(255,255,255,0.18)";
const TRACK_FOCUS_OFF = "rgba(6,6,6,0.35)";

export interface TvListRowProps extends Omit<TvFocusableProps, "children" | "style" | "ring"> {
	label: string;
	value?: string;
	icon?: LucideIcon;
	toggle?: boolean;
	selected?: boolean;
	destructive?: boolean;
}

function toggleTrackColor(on: boolean, focused: boolean) {
	if (on) return tvColors.accent;
	return focused ? TRACK_FOCUS_OFF : TRACK_IDLE;
}

function rowForeground(focused: boolean, destructive: boolean) {
	if (focused) return tvColors.focusText;
	return destructive ? tvColors.danger : tvColors.textPrimary;
}

function rowBackground(focused: boolean, selected: boolean) {
	if (focused) return tvColors.focusFill;
	return selected ? tvColors.surfaceElevated : tvColors.surface;
}

function TvToggle({ on, focused }: { on: boolean; focused: boolean }) {
	const track = toggleTrackColor(on, focused);
	return (
		<View
			style={{
				width: TRACK_WIDTH,
				height: TRACK_HEIGHT,
				borderRadius: TRACK_HEIGHT / 2,
				padding: KNOB_INSET,
				justifyContent: "center",
				alignItems: on ? "flex-end" : "flex-start",
				backgroundColor: track,
			}}
		>
			<View style={{ width: KNOB_SIZE, height: KNOB_SIZE, borderRadius: KNOB_SIZE / 2, backgroundColor: tvColors.textPrimary }} />
		</View>
	);
}

export function TvListRow({ label, value, icon: Icon, toggle, selected = false, destructive = false, ...props }: TvListRowProps) {
	return (
		<TvFocusable
			ring={false}
			scale={1.02}
			accessibilityRole={toggle === undefined ? "button" : "switch"}
			accessibilityState={toggle === undefined ? { selected } : { checked: toggle, selected }}
			{...props}
		>
			{({ focused }) => {
				const foreground = rowForeground(focused, destructive);
				const secondary = focused ? tvColors.focusText : tvColors.textSecondary;
				const background = rowBackground(focused, selected);
				return (
					<View
						style={{
							flexDirection: "row",
							alignItems: "center",
							gap: 16,
							minHeight: tvSize(56),
							paddingHorizontal: 20,
							borderRadius: tvMetrics.radius,
							backgroundColor: background,
						}}
					>
						{Icon !== undefined ? <Icon size={tvSize(22)} color={foreground} /> : null}
						<TvText variant="label" color={foreground} style={{ flex: 1 }}>
							{label}
						</TvText>
						{value !== undefined ? (
							<TvText
								variant="label"
								color={secondary}
								numberOfLines={1}
								style={{ flexShrink: 1, maxWidth: tvSize(260), textAlign: "right" }}
							>
								{value}
							</TvText>
						) : null}
						{toggle !== undefined ? <TvToggle on={toggle} focused={focused} /> : null}
					</View>
				);
			}}
		</TvFocusable>
	);
}
