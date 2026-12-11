import type { ThemePreference, ThemeScheme } from "@/common/lib/theme";

export interface ResolveSchemeInput {
	forceScheme: ThemeScheme | undefined;
	preference: ThemePreference;
	systemScheme: ThemeScheme;
	isTv: boolean;
}

export function resolveScheme({ forceScheme, preference, systemScheme, isTv }: ResolveSchemeInput): ThemeScheme {
	if (forceScheme !== undefined) return forceScheme;
	if (preference !== "system") return preference;
	return isTv ? "dark" : systemScheme;
}
