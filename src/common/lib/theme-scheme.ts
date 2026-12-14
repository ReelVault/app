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

export interface ThemeMirrorUpdateInput {
	sessionActive: boolean;
	activeProfileId: string | undefined;
	storedCookieProfileId: string | undefined;
	storedPreference: ThemePreference;
	storedProfileId: string | undefined;
	serverPreference: ThemePreference | undefined;
}

/** The mirror to write for the current session, or undefined when the stored one already belongs to it. */
export function resolveThemeMirrorUpdate(
	input: ThemeMirrorUpdateInput,
): { preference: ThemePreference; profileId: string | undefined } | undefined {
	if (!input.sessionActive) return { preference: "system", profileId: undefined };
	if (input.activeProfileId !== undefined) {
		if (input.serverPreference !== undefined) {
			return { preference: input.serverPreference, profileId: input.activeProfileId };
		}
		if (input.storedProfileId !== undefined && input.storedProfileId !== input.activeProfileId) {
			return { preference: "system", profileId: undefined };
		}
		return undefined;
	}
	// The identity is ready from the stored profile cookie but the profile has not been derived yet:
	// keep the mirror for that cookie's profile instead of clearing it before boot can apply it.
	if (input.storedProfileId !== undefined && input.storedProfileId !== input.storedCookieProfileId) {
		return { preference: "system", profileId: undefined };
	}
	return undefined;
}
