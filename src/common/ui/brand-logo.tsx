import type { ReactNode } from "react";
import type { ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

import { darkColors } from "@/common/lib/theme";
import { useThemeOptional } from "@/common/lib/theme-context";
import { LOGO_ICON_PATHS, LOGO_PRIMARY_PATH, LOGO_WHITE_PATH, REEL_YELLOW } from "@/common/ui/brand-paths";

export function ClapperIcon({ size = 28 }: { size?: number }): ReactNode {
	return (
		<Svg viewBox="1120 110 500 280" width={size} height={size * 0.56}>
			{LOGO_ICON_PATHS.map((path) => (
				<Path key={path} d={path} fill={REEL_YELLOW} />
			))}
		</Svg>
	);
}

export function BrandLogo({ size = 30, style }: { size?: number; style?: ViewStyle }): ReactNode {
	const colors = useThemeOptional()?.colors ?? darkColors;
	return (
		<Svg viewBox="0 0 2000 500" width={size * 4} height={size} style={style}>
			<Path d={LOGO_PRIMARY_PATH} fill={colors.accent} />
			<Path d={LOGO_WHITE_PATH} fill={colors.textPrimary} />
			{LOGO_ICON_PATHS.map((path) => (
				<Path key={path} d={path} fill={REEL_YELLOW} />
			))}
		</Svg>
	);
}
