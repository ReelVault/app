import type { UpdateProfilePreferences } from "@reelvault/sdk/common";

import { useSessionStore } from "@/common/features/session/session-store";
import { useNextUpRules, useProfilePreferences, useUpdateNextUpMaxAge, useUpdatePreferences } from "@/common/features/settings/hooks";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";

/**
 * Shared state of the settings screens: the session identity, the profile
 * preferences query and update mutation, and the next-up rules query and
 * max-age mutation. Each platform renders the rows with its own controls
 * (phone cycles options on tap, TV opens a picker) from the descriptors in
 * `settings-descriptor`.
 */
export function useSettingsScreen() {
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const {
		data: preferences,
		isPending: preferencesPending,
		isError: preferencesFailed,
		refetch: refetchPreferences,
	} = useProfilePreferences();
	const update = useUpdatePreferences();
	const nextUpQuery = useNextUpRules();
	const nextUpMutation = useUpdateNextUpMaxAge();

	const saveFailed = update.isError || nextUpMutation.isError;
	const preferencesStale = staleErrorVisible({ queryFailed: preferencesFailed, hasData: preferences !== undefined });
	const nextUpStale = staleErrorVisible({ queryFailed: nextUpQuery.isError, hasData: nextUpQuery.data !== undefined });

	const applyPreference = (delta: UpdateProfilePreferences): void => {
		update.mutate(delta);
	};

	const retryPreferences = (): void => {
		detach(refetchPreferences());
	};

	const retryNextUp = (): void => {
		detach(nextUpQuery.refetch());
	};

	const changeNextUpMaxAge = (option: string): void => {
		nextUpMutation.mutate(option);
	};

	return {
		user,
		activeProfile,
		serverUrl,
		preferences,
		preferencesPending,
		preferencesFailed,
		retryPreferences,
		preferencesStale,
		update,
		applyPreference,
		saveFailed,
		nextUpQuery,
		nextUpMutation,
		nextUpStale,
		retryNextUp,
		changeNextUpMaxAge,
	};
}
