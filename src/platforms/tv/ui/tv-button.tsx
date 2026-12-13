import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { TvFocusable, type TvFocusableProps } from "./tv-focusable";
import { TvText } from "./tv-text";
import { tvColors } from "./tv-theme";

export interface TvButtonProps extends Omit<TvFocusableProps, "children" | "style"> {
	label: string;
	icon?: LucideIcon;
	primary?: boolean;
}

function buttonBackground(focused: boolean, primary: boolean): string {
	if (focused) return tvColors.focusFill;
	return primary ? tvColors.accent : "rgba(255,255,255,0.16)";
}

export function TvButton({ label, icon: Icon, primary = false, ...props }: TvButtonProps): ReactNode {
	return (
		<TvFocusable ring={false} scale={1.06} borderRadius={999} {...props}>
			{({ focused }) => {
				const background = buttonBackground(focused, primary);
				const foreground = focused || primary ? tvColors.focusText : tvColors.textPrimary;
				return (
					<View
						style={{
							flexDirection: "row",
							alignItems: "center",
							gap: 8,
							height: 40,
							paddingHorizontal: 22,
							borderRadius: 999,
							backgroundColor: background,
						}}
					>
						{Icon !== undefined && <Icon size={20} color={foreground} />}
						<TvText variant="label" color={foreground} numberOfLines={1} style={{ flexShrink: 1 }}>
							{label}
						</TvText>
					</View>
				);
			}}
		</TvFocusable>
	);
}
