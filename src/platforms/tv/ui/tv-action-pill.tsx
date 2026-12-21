import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { tvColors, tvSize } from "./tokens";
import { TvFocusable, type TvFocusableProps } from "./tv-focusable";
import { TvText } from "./tv-text";

export interface TvActionPillProps extends Omit<TvFocusableProps, "children" | "style" | "ring" | "scale" | "borderRadius"> {
	label: string;
	icon: LucideIcon;
	active?: boolean;
	primary?: boolean;
	progressPercent?: number;
	/** Icon only until focused, so a row of actions stays on one line. */
	compact?: boolean;
}

function pillBackground(focused: boolean, primary: boolean): string {
	if (focused) return tvColors.focusFill;
	if (primary) return tvColors.accent;
	return "rgba(255,255,255,0.12)";
}

function pillForeground(focused: boolean, primary: boolean): string {
	if (focused) return tvColors.focusText;
	return primary ? tvColors.onAccent : tvColors.textPrimary;
}

function pillIconColor(focused: boolean, active: boolean, foreground: string): string {
	if (focused) return tvColors.focusText;
	return active ? tvColors.accent : foreground;
}

export function TvActionPill({
	label,
	icon: Icon,
	active = false,
	primary = false,
	progressPercent = 0,
	compact = false,
	...props
}: TvActionPillProps): ReactNode {
	return (
		<TvFocusable
			ring={false}
			scale={1.06}
			borderRadius={999}
			accessibilityLabel={label}
			accessibilityState={{ selected: active }}
			{...props}
		>
			{({ focused }) => {
				const background = pillBackground(focused, primary);
				const foreground = pillForeground(focused, primary);
				const iconColor = pillIconColor(focused, active, foreground);
				return (
					<View
						style={{
							height: tvSize(44),
							flexDirection: "row",
							alignItems: "center",
							gap: 8,
							justifyContent: "center",
							minWidth: tvSize(44),
							paddingHorizontal: compact && !focused ? 0 : tvSize(16),
							borderRadius: 999,
							overflow: "hidden",
							backgroundColor: background,
						}}
					>
						<Icon size={tvSize(20)} color={iconColor} />
						{compact && !focused ? null : (
							<TvText variant="label" color={foreground}>
								{label}
							</TvText>
						)}
						{progressPercent > 0 ? (
							<View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, backgroundColor: "rgba(0,0,0,0.35)" }}>
								<View
									style={{
										width: `${Math.min(100, progressPercent)}%`,
										height: 4,
										backgroundColor: focused ? tvColors.focusText : tvColors.onAccent,
									}}
								/>
							</View>
						) : null}
					</View>
				);
			}}
		</TvFocusable>
	);
}
