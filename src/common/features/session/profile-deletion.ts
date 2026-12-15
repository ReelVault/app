export interface DeleteProfileDeps {
	deleteProfile: () => Promise<unknown>;
	profileId: string;
	activeProfileId: string | undefined;
	invalidateProfiles: () => Promise<unknown>;
	validateSession: () => Promise<void>;
}

/**
 * Deletes a profile and keeps the session state aligned with the cookies the
 * server expires when the deleted profile was the active one: the session is
 * re-derived so it presents the profile picker instead of the deleted profile.
 */
export async function deleteProfileAndSyncSession(deps: DeleteProfileDeps): Promise<void> {
	await deps.deleteProfile();
	await deps.invalidateProfiles();
	if (deps.activeProfileId === deps.profileId) await deps.validateSession();
}
