import type { Profile } from "@reelvault/sdk/common";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { profileHasPinFields } from "@/common/api/queries/fields";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { isValidPin, isValidUnlockPin, sanitizePin, sanitizeUnlockPin } from "@/common/features/session/pin-policy";
import { useSessionStore } from "@/common/features/session/session-store";
import { profileSwitchNeedsPin } from "@/common/features/viewer/viewer-logic";
import { translateError } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { withBusy, withCleanup } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";

export const NO_PROFILE_POLICY = "";

/** Matches the server's profile name cap (`MAX_PROFILE_NAME_LENGTH`, error `profile.name_too_long`). */
export const PROFILE_NAME_MAX_LENGTH = 100;

export function useProfilesQueries(sessionReady: boolean) {
	const profilesQuery = useQuery({
		queryKey: queryKeys.profiles,
		queryFn: () => reelvault.profiles.list(),
		enabled: sessionReady,
	});
	const policiesQuery = useQuery({
		queryKey: queryKeys.profilePolicies,
		queryFn: () => reelvault.profiles.listPolicies(),
		enabled: sessionReady,
	});
	return { profilesQuery, profiles: profilesQuery.data?.data ?? [], policiesQuery, policies: policiesQuery.data ?? [] };
}

export function usePinUnlock(profile: Profile | undefined, onSelected: () => void) {
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const [pin, setPinState] = useState("");
	const [selecting, setSelecting] = useState(false);

	const setPin = (value: string): void => {
		setPinState(sanitizeUnlockPin(value));
	};

	const submit = (): void => {
		if (profile === undefined || selecting || !isValidUnlockPin(pin)) return;
		detach(
			withBusy(setSelecting, async () => {
				const switched = await selectProfile(profile.id, pin);
				if (switched) {
					onSelected();
				} else {
					setPinState("");
				}
			}),
		);
	};

	return { pin, setPin, selecting, errorMessage, submit, canSubmit: isValidUnlockPin(pin) && !selecting };
}

export function useProfileSelection(options: {
	onSelected: () => void;
	onPinRequired: (profile: Profile) => void;
	onError?: (message: string) => void;
	clearSessionError?: boolean;
	setBusy?: (busy: boolean) => void;
}) {
	const { onSelected, onPinRequired, onError, clearSessionError = false, setBusy } = options;
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const clearError = useSessionStore((state) => state.clearError);
	const switchingRef = useRef<string | null>(null);
	const [error, setError] = useState<string | undefined>();

	const choose = async (profile: Profile): Promise<void> => {
		if (switchingRef.current !== null) return;
		setError(undefined);
		if (clearSessionError) clearError();
		switchingRef.current = profile.id;
		setBusy?.(true);
		await withCleanup(
			async () => {
				try {
					const { hasPin } = await reelvault.profiles.get(profile.id, { fields: profileHasPinFields });
					if (hasPin) {
						onPinRequired(profile);
						return;
					}
					// Leaving a switch-locked profile for a different policy needs the target
					// PIN as proof; without one the server refuses, so say so here instead.
					if (profileSwitchNeedsPin(useSessionStore.getState().activeProfile, profile)) {
						const message = t().profileSwitchLocked();
						setError(message);
						onError?.(message);
						return;
					}
					const switched = await selectProfile(profile.id);
					if (switched) onSelected();
				} catch {
					const message = t().errorGeneric();
					setError(message);
					onError?.(message);
				}
			},
			() => {
				switchingRef.current = null;
				setBusy?.(false);
			},
		);
	};

	return { choose, error };
}

export function useCreateProfile(options: {
	onCreated: () => void;
	clearSessionError?: boolean;
	fallbackToSessionError?: boolean;
	policiesLoadFailed?: boolean;
}) {
	const { onCreated, clearSessionError = false, fallbackToSessionError = false, policiesLoadFailed = false } = options;
	const queryClient = useQueryClient();
	const clearError = useSessionStore((state) => state.clearError);
	const sessionErrorMessage = useSessionStore((state) => state.errorMessage);
	const [name, setName] = useState("");
	const [pin, setPinState] = useState("");
	const [policyId, setPolicyId] = useState(NO_PROFILE_POLICY);
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | undefined>();

	const setPin = (value: string): void => {
		setPinState(sanitizePin(value));
	};

	const create = (): void => {
		const trimmedName = name.trim();
		if (creating) return;
		if (trimmedName.length === 0) {
			setError(t().profileNameRequired());
			return;
		}
		if (!isValidPin(pin)) {
			setError(t().pinHint());
			return;
		}
		// Without the policies list the picker is hidden; creating anyway would silently send policyId: null.
		if (policiesLoadFailed) {
			setError(t().errorGeneric());
			return;
		}
		setError(undefined);
		if (clearSessionError) clearError();
		detach(
			withBusy(setCreating, async () => {
				try {
					await reelvault.profiles.create({
						name: trimmedName,
						policyId: policyId === NO_PROFILE_POLICY ? null : policyId,
						...(pin.length > 0 ? { pin } : {}),
					});
					await queryClient.invalidateQueries({ queryKey: queryKeys.profiles });
					onCreated();
				} catch (createError) {
					setError(translateError(createError));
				}
			}),
		);
	};

	const displayedError = fallbackToSessionError ? (error ?? sessionErrorMessage) : error;
	const canSubmit = name.trim().length > 0 && isValidPin(pin) && !creating && !policiesLoadFailed;
	return { name, setName, pin, setPin, policyId, setPolicyId, creating, error, displayedError, canSubmit, create };
}
