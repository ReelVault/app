import { createContext, type ReactNode, use, useMemo } from "react";
import { useColorScheme } from "react-native";

import { isTvBuild } from "@/common/lib/build-variant";
import { darkColors, lightColors, type ThemeColors, type ThemePreference, type ThemeScheme } from "@/common/lib/theme";
import { resolveScheme, useThemePreference } from "@/common/lib/use-theme-preference";

export interface ThemeContextValue {
	colors: ThemeColors;
	scheme: ThemeScheme;
	preference: ThemePreference;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({
	children,
	forceScheme,
	profileId,
}: {
	children: ReactNode;
	forceScheme?: ThemeScheme;
	profileId?: string;
}) {
	const preference = useThemePreference(profileId);
	const systemColorScheme = useColorScheme();
	const systemScheme: ThemeScheme = systemColorScheme === "light" ? "light" : "dark";
	const scheme = resolveScheme({ forceScheme, preference, systemScheme, isTv: isTvBuild });
	const value = useMemo<ThemeContextValue>(
		() => ({ colors: scheme === "dark" ? darkColors : lightColors, scheme, preference }),
		[scheme, preference],
	);
	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
	const context = use(ThemeContext);
	if (!context) throw new Error("useTheme must be used within ThemeProvider");
	return context;
}

/** For shared components that also render on TV, which mounts no ThemeProvider and is always dark. */
export function useThemeOptional(): ThemeContextValue | undefined {
	return use(ThemeContext);
}
