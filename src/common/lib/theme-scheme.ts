import type { ThemePreference, ThemeScheme } from "@/common/lib/theme";

export interface ResolveSchemeInput {
	forceScheme: ThemeScheme | undefined;
	preference: ThemePreference;
	systemScheme: ThemeScheme;
	isTv: boolean;
}

export function resolveScheme({ forceScheme, preference, systemScheme, isTv }: ResolveSchemeInput): ThemeScheme {
	// The TV kit is hard-coded dark, so a light profile preference must never resolve light there.
	if (isTv) return "dark";
	if (forceScheme !== undefined) return forceScheme;
	if (preference !== "system") return preference;
	return systemScheme;
}

/** The persisted boot mirror applies only to the profile it was written for. */
export function resolveMirroredPreference(
	storedPreference: ThemePreference,
	storedProfileId: string | undefined,
	activeProfileId: string | undefined,
): ThemePreference {
	return activeProfileId !== undefined && storedProfileId === activeProfileId ? storedPreference : "system";
}
