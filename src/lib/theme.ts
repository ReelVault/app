import { phoneIconSize, phoneLayout, phoneSpacing, phoneTypography } from "@/design/phone/tokens";
import { tvIconSize, tvLayout, tvSpacing, tvTypography } from "@/design/tv/tokens";
import { isTvBuild } from "@/lib/build-variant";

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
	background: "#0C0C0C",
	surface: "#121212",
	surfaceElevated: "#1A1A1A",
	border: "#2E2E2E",
	textPrimary: "#F5F5F5",
	textMuted: "#9A9A9A",
	accent: "#00E676",
	accentPressed: "#00C853",
	onAccent: "#0C0C0C",
	onDanger: "#FFFFFF",
	danger: "#E5484D",
	dangerPressed: "#C93A3F",
	success: "#00E676",
	warning: "#F5C518",
	skeleton: "#181818",
	scrim: "rgba(12,12,12,0.96)",
	tabInactive: "#D4D4D4",
	online: "#00E676",
	offline: "#6B6B6B",
	rating: "#F5C518",
};

export const lightColors: ThemeColors = {
	background: "#F4F5F4",
	surface: "#FFFFFF",
	surfaceElevated: "#FFFFFF",
	border: "#D8DAD8",
	textPrimary: "#131313",
	textMuted: "#5F615F",
	accent: "#00A152",
	accentPressed: "#15803D",
	onAccent: "#FFFFFF",
	onDanger: "#FFFFFF",
	danger: "#D33B40",
	dangerPressed: "#B72F34",
	success: "#16A34A",
	warning: "#B98A0B",
	skeleton: "#E8EAE8",
	scrim: "rgba(244, 245, 244, 0.94)",
	tabInactive: "#757775",
	online: "#00A152",
	offline: "#9B9D9B",
	rating: "#B98A0B",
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
