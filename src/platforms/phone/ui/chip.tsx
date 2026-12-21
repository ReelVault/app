import { BlurView } from "expo-blur";
import type { ComponentRef, ReactNode, RefObject } from "react";
import { StyleSheet, View } from "react-native";

import { withAlpha } from "@/common/lib/color";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";

import { AppPressable } from "./app-pressable";

const GLASS_SURFACE_ALPHA = 0.35;
const GLASS_BLUR_INTENSITY = 30;
const GLASS_BORDER_ALPHA = 0.16;

const styles = StyleSheet.create({
	chip: {
		...rowStyle({ gap: "sm", align: "center" }),
		minHeight: layout.touchTarget,
		paddingHorizontal: spacing.lg,
		borderRadius: radius.full,
		borderWidth: layout.hairline,
		overflow: "hidden",
	},
});

interface ChipProps {
	label: string;
	detail?: string;
	icon?: ReactNode;
	selected?: boolean;
	glass?: boolean;
	/** Android blurs only the content inside this BlurTargetView. */
	blurTarget?: RefObject<ComponentRef<typeof View> | null>;
	onPress: () => void;
}

export function ChipGroup({ children }: { children: ReactNode }) {
	return (
		<Row gap="sm" wrap>
			{children}
		</Row>
	);
}

export function Chip({ label, detail, icon, selected = false, glass = false, blurTarget, onPress }: ChipProps) {
	const { colors, scheme } = useTheme();
	const textColor = selected ? colors.onAccent : colors.textPrimary;
	const idleSurface = glass
		? { backgroundColor: withAlpha(colors.surface, GLASS_SURFACE_ALPHA), borderColor: withAlpha(colors.textPrimary, GLASS_BORDER_ALPHA) }
		: { backgroundColor: colors.surfaceElevated, borderColor: colors.border };
	const surface = selected ? { backgroundColor: colors.accent, borderColor: colors.accent } : idleSurface;
	return (
		<AppPressable
			style={[styles.chip, surface]}
			onPress={onPress}
			accessibilityLabel={detail ? `${label}, ${detail}` : label}
			accessibilityState={{ selected }}
		>
			{glass && !selected ? (
				<BlurView
					intensity={GLASS_BLUR_INTENSITY}
					tint={scheme === "dark" ? "dark" : "light"}
					blurMethod="dimezisBlurViewSdk31Plus"
					blurTarget={blurTarget}
					style={StyleSheet.absoluteFill}
				/>
			) : null}
			{icon}
			<View>
				<AppText variant="label" color={textColor}>
					{label}
				</AppText>
				{detail ? (
					<AppText variant="caption" numberOfLines={1}>
						{detail}
					</AppText>
				) : null}
			</View>
		</AppPressable>
	);
}
