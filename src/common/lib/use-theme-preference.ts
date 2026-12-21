import { useEffect } from "react";
import { useStore } from "zustand";

import { detach } from "@/common/lib/detach";
import type { ThemePreference, ThemeScheme } from "@/common/lib/theme";
import { themeStore } from "@/common/lib/theme-store";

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

/** What the sync caller knows about the session and the server preference; the stored mirror is read from the store. */
export interface ThemePreferenceSyncInput {
	sessionActive: boolean;
	activeProfileId: string | undefined;
	cookieProfileId: string | undefined;
	serverPreference: ThemePreference | undefined;
}

/**
 * Applies the mirror update for the current session to the store: the server preference wins
 * once the profile is derived, a stale mirror is cleared on profile switch, and an ended
 * session (logout, expiry) clears it, so a previous profile's theme can never leak across profiles.
 */
export function syncThemePreference(input: ThemePreferenceSyncInput): void {
	const store = themeStore.getState();
	const update = resolveThemeMirrorUpdate({ ...input, storedCookieProfileId: input.cookieProfileId, storedProfileId: store.profileId });
	if (update === undefined) return;
	if (update.profileId === undefined) store.clearPreference();
	else store.setPreference(update.preference, update.profileId);
}

/**
 * The single owner of the theme preference lifecycle: rehydrates the persisted boot mirror,
 * optionally syncs it from the session and the server preference, and derives the preference
 * that applies to `profileId`. Sync inputs are passed only by the root sync caller inside the
 * query client; plain providers (including nested forced-scheme ones) omit them.
 */
export function useThemePreference(profileId: string | undefined, syncInput?: ThemePreferenceSyncInput): ThemePreference {
	useEffect(() => {
		detach(themeStore.persist.rehydrate());
	}, []);
	const sessionActive = syncInput?.sessionActive;
	const activeProfileId = syncInput?.activeProfileId;
	const cookieProfileId = syncInput?.cookieProfileId;
	const serverPreference = syncInput?.serverPreference;
	const syncEnabled = syncInput !== undefined;
	useEffect(() => {
		if (!syncEnabled) return;
		syncThemePreference({
			sessionActive: sessionActive ?? false,
			activeProfileId,
			cookieProfileId,
			serverPreference,
		});
	}, [syncEnabled, sessionActive, activeProfileId, cookieProfileId, serverPreference]);
	const storedPreference = useStore(themeStore, (state) => state.preference);
	const storedProfileId = useStore(themeStore, (state) => state.profileId);
	return resolveMirroredPreference(storedPreference, storedProfileId, profileId);
}
