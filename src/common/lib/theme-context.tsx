import { createContext, type ReactNode, use, useEffect, useMemo } from "react";
import { useColorScheme } from "react-native";
import { useStore } from "zustand";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { darkColors, lightColors, type ThemeColors, type ThemePreference, type ThemeScheme } from "@/common/lib/theme";
import { resolveMirroredPreference, resolveScheme } from "@/common/lib/theme-scheme";
import { themeStore } from "@/common/lib/theme-store";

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
	useEffect(() => {
		detach(themeStore.persist.rehydrate());
	}, []);
	const storedPreference = useStore(themeStore, (state) => state.preference);
	const storedProfileId = useStore(themeStore, (state) => state.profileId);
	const preference = resolveMirroredPreference(storedPreference, storedProfileId, profileId);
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
