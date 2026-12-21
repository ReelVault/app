import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";

import { tvColors, tvSize } from "./tokens";
import { TvFocusable, type TvFocusableProps } from "./tv-focusable";
import { TvText } from "./tv-text";

export interface TvButtonProps extends Omit<TvFocusableProps, "children" | "style"> {
	label: string;
	icon?: LucideIcon;
	primary?: boolean;
	loading?: boolean;
}

function buttonBackground(focused: boolean, primary: boolean): string {
	if (focused) return tvColors.focusFill;
	return primary ? tvColors.accent : "rgba(255,255,255,0.16)";
}

export function TvButton({ label, icon: Icon, primary = false, loading = false, ...rest }: TvButtonProps): ReactNode {
	const props = {
		...rest,
		disabled: loading ? true : rest.disabled,
		accessibilityLabel: rest.accessibilityLabel ?? label,
		accessibilityState: loading ? { ...rest.accessibilityState, busy: true } : rest.accessibilityState,
	};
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
							height: tvSize(40),
							paddingHorizontal: tvSize(22),
							borderRadius: 999,
							backgroundColor: background,
						}}
					>
						{loading ? (
							<ActivityIndicator size="small" color={foreground} />
						) : (
							<>
								{Icon !== undefined && <Icon size={tvSize(20)} color={foreground} />}
								<TvText variant="label" color={foreground} numberOfLines={1} style={{ flexShrink: 1 }}>
									{label}
								</TvText>
							</>
						)}
					</View>
				);
			}}
		</TvFocusable>
	);
}
