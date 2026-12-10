import type { Profile } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { sanitizePin } from "@/features/session/pin-policy";
import { useSessionStore } from "@/features/session/session-store";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";

export function useProfilesQueries(sessionReady: boolean) {
	const profilesQuery = useQuery({
		queryKey: queryKeys.profiles,
		queryFn: () => reelvault.profiles.getAll(),
		enabled: sessionReady,
	});
	const { data: policyData } = useQuery({
		queryKey: queryKeys.profilePolicies,
		queryFn: () => reelvault.profiles.listPolicies(),
		enabled: sessionReady,
	});
	return { profilesQuery, profiles: profilesQuery.data?.data ?? [], policies: policyData ?? [] };
}

export function usePinUnlock(profile: Profile | undefined, onSelected: () => void) {
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const [pin, setPinState] = useState("");
	const [selecting, setSelecting] = useState(false);

	const setPin = (value: string): void => {
		setPinState(sanitizePin(value));
	};

	const submit = (): void => {
		if (profile === undefined || selecting || pin.length === 0) return;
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

	return { pin, setPin, selecting, errorMessage, submit, canSubmit: pin.length > 0 && !selecting };
}
