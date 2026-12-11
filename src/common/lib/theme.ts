import { phoneIconSize, phoneLayout, phoneSpacing, phoneTypography } from "@/common/design/phone/tokens";
import { tvIconSize, tvLayout, tvSpacing, tvTypography } from "@/common/design/tv/tokens";
import { isTvBuild } from "@/common/lib/build-variant";

export interface ThemeColors {
	background: string;
	surface: string;
	surfaceElevated: string;
	border: string;
	textPrimary: string;
	textMuted: string;
	accent: string;
	accentPressed: string;
	onAccent: string;
	onDanger: string;
	danger: string;
	dangerPressed: string;
	success: string;
	warning: string;
	skeleton: string;
	scrim: string;
	tabInactive: string;
	online: string;
	offline: string;
	rating: string;
}

export const darkColors: ThemeColors = {
	background: "#060606",
	surface: "#0D0D0D",
	surfaceElevated: "#1B1B1B",
	border: "#292929",
	textPrimary: "#EEEEEE",
	textMuted: "#9E9E9E",
	accent: "#50F483",
	accentPressed: "#33E070",
	onAccent: "#020703",
	onDanger: "#EDF4EE",
	danger: "#EE343B",
	dangerPressed: "#D81327",
	success: "#3AC175",
	warning: "#E9AB2B",
	skeleton: "#1B1B1B",
	scrim: "rgba(6, 6, 6, 0.96)",
	tabInactive: "#9E9E9E",
	online: "#3AC175",
	offline: "#9E9E9E",
	rating: "#E9AB2B",
};

export const lightColors: ThemeColors = {
	background: "#FAFAFA",
	surface: "#FFFFFF",
	surfaceElevated: "#EEEEEE",
	border: "#D4D4D4",
	textPrimary: "#181818",
	textMuted: "#585858",
	accent: "#00852E",
	accentPressed: "#00731A",
	onAccent: "#F9FDFA",
	onDanger: "#F4FAF5",
	danger: "#CC272E",
	dangerPressed: "#B7001B",
	success: "#007A34",
	warning: "#B57D00",
	skeleton: "#EEEEEE",
	scrim: "rgba(250, 250, 250, 0.94)",
	tabInactive: "#585858",
	online: "#007A34",
	offline: "#585858",
	rating: "#B57D00",
};

type Scale<K extends string> = Readonly<Record<K, number>>;

type SpacingKey = "hairline" | "xs" | "sm" | "md" | "lg" | "xl" | "xxl";
type TypographyKey = "hero" | "display" | "title" | "heading" | "body" | "label" | "caption";
type IconSizeKey = "xs" | "sm" | "md" | "lg" | "xl";

export const spacing: Scale<SpacingKey> = isTvBuild ? tvSpacing : phoneSpacing;

export const radius = { sm: 8, md: 12, lg: 16, full: 999 } as const;

export const typography: Scale<TypographyKey> = isTvBuild ? tvTypography : phoneTypography;

export const iconSize: Scale<IconSizeKey> = isTvBuild ? tvIconSize : phoneIconSize;

export const overlay = {
	soft: "rgba(0, 0, 0, 0.45)",
	medium: "rgba(0, 0, 0, 0.6)",
	strong: "rgba(0, 0, 0, 0.75)",
	black: "#000000",
	white: "#FFFFFF",
} as const;

export const layout: Readonly<Record<keyof typeof phoneLayout, number>> = isTvBuild ? tvLayout : phoneLayout;

export type ThemeScheme = "light" | "dark";
export type ThemePreference = "system" | ThemeScheme;
