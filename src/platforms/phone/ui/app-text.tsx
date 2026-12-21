import { Text, type TextProps, type TextStyle } from "react-native";

import { fontFamily } from "@/common/lib/fonts";
import type { ThemeColors } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { typography } from "@/platforms/phone/ui/tokens";

type AppTextVariant = "display" | "title" | "heading" | "subtitle" | "body" | "label" | "caption" | "error";

const WEIGHTS: Record<AppTextVariant, TextStyle> = {
	display: { fontSize: typography.display, fontFamily: fontFamily.display },
	title: { fontSize: typography.title, fontFamily: fontFamily.title },
	heading: { fontSize: typography.heading, fontFamily: fontFamily.heading },
	subtitle: { fontSize: typography.heading, fontFamily: fontFamily.heading },
	body: { fontSize: typography.body, fontFamily: fontFamily.body },
	label: { fontSize: typography.label, fontFamily: fontFamily.label },
	caption: { fontSize: typography.caption, fontFamily: fontFamily.body },
	error: { fontSize: typography.label, fontFamily: fontFamily.label },
};

interface AppTextProps extends TextProps {
	variant?: AppTextVariant;
	color?: string;
}

function defaultColor(variant: AppTextVariant, colors: ThemeColors): string {
	if (variant === "error") return colors.danger;
	if (variant === "caption") return colors.textMuted;
	return colors.textPrimary;
}

export function AppText({ variant = "body", color, style, ...props }: AppTextProps) {
	const { colors } = useTheme();
	return <Text style={[WEIGHTS[variant], { color: color ?? defaultColor(variant, colors) }, style]} {...props} />;
}
