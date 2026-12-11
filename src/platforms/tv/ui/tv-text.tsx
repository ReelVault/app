import { Text, type TextProps, type TextStyle } from "react-native";
import { fontFamily } from "@/common/lib/fonts";
import { tvColors, tvFont } from "./tv-theme";

type TvTextVariant = "hero" | "title" | "heading" | "body" | "label" | "caption";

const VARIANTS: Record<TvTextVariant, TextStyle> = {
	hero: { fontSize: tvFont.hero, fontFamily: fontFamily.display, lineHeight: tvFont.hero + 6, color: tvColors.textPrimary },
	title: { fontSize: tvFont.title, fontFamily: fontFamily.title, lineHeight: tvFont.title + 6, color: tvColors.textPrimary },
	heading: { fontSize: tvFont.heading, fontFamily: fontFamily.heading, lineHeight: tvFont.heading + 6, color: tvColors.textPrimary },
	body: { fontSize: tvFont.body, fontFamily: fontFamily.body, lineHeight: tvFont.body + 6, color: tvColors.textSecondary },
	label: { fontSize: tvFont.label, fontFamily: fontFamily.label, lineHeight: tvFont.label + 5, color: tvColors.textPrimary },
	caption: { fontSize: tvFont.caption, fontFamily: fontFamily.body, lineHeight: tvFont.caption + 4, color: tvColors.textSecondary },
};

export interface TvTextProps extends TextProps {
	variant?: TvTextVariant;
	color?: string;
}

export function TvText({ variant = "body", color, style, ...props }: TvTextProps) {
	return <Text allowFontScaling={false} style={[VARIANTS[variant], color !== undefined && { color }, style]} {...props} />;
}
