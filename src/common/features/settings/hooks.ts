import type { ChangePasswordRequest, UpdateProfilePreferences } from "@reelvault/sdk/common";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";

import { watchedHistoryFields } from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { invalidateWatchedStateCaches } from "@/common/features/details/watched-state-invalidations";
import { useSessionStore } from "@/common/features/session/session-store";
import { maxAgeDaysForValue } from "@/common/features/settings/settings-options";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

const HISTORY_PAGE_SIZE = 30;

/** Profile preferences options, shared by the hook and prefetchers so a landed prefetch is the same cache entry. */
export function preferencesQueryOptions(profileId: string) {
	return {
		queryKey: [...queryKeys.me, "preferences", profileId],
		queryFn: () => reelvault.profiles.getPreferences(profileId),
	};
}

export function useProfilePreferences() {
	const ready = useSessionStore((state) => state.status === "ready");
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	return useQuery({
		...preferencesQueryOptions(activeProfileId ?? ""),
		enabled: ready && activeProfileId !== undefined,
	});
}

export function useNextUpRules() {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: queryKeys.nextUpRules,
		queryFn: () => reelvault.me.getNextUpRules(),
		enabled: ready,
	});
}

export function useUpdateNextUpMaxAge() {
	return useMutation({
		mutationFn: (value: string) => reelvault.me.updateNextUpMaxAgeDays(maxAgeDaysForValue(value)),
		onSuccess: () => detach(queryClient.invalidateQueries({ queryKey: queryKeys.nextUpRules })),
		onError: () => showToast(t().errorGeneric(), "error"),
	});
}

export function useUpdatePreferences() {
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	return useMutation({
		mutationFn: (delta: UpdateProfilePreferences) => reelvault.profiles.updatePreferences(activeProfileId ?? "", delta),
		// The updated query data feeds the theme sync in the app root, which owns the boot mirror.
		onSuccess: (preferences) => {
			queryClient.setQueryData([...queryKeys.me, "preferences", activeProfileId ?? ""], preferences);
		},
	});
}

export function useAuthSessions() {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: [...queryKeys.me, "sessions"],
		queryFn: () => reelvault.me.listSessions(),
		enabled: ready,
	});
}

export function useRevokeSession() {
	return useMutation({
		mutationFn: (sessionId: string) => reelvault.me.revokeSession(sessionId),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.me, "sessions"] }));
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
}

type HistoryPage = Awaited<ReturnType<typeof fetchHistoryPage>>;

function fetchHistoryPage(page: number) {
	return reelvault.me.listWatchedHistory({
		page,
		limit: HISTORY_PAGE_SIZE,
		fields: watchedHistoryFields,
		// The rows are core by default: the relations the fields project come only when included.
		include: ["metadata", "episode", "backdrop"],
	});
}

export function useWatchedHistory() {
	const ready = useSessionStore((state) => state.status === "ready");
	return useInfiniteQuery({
		queryKey: [...queryKeys.me, "history"],
		initialPageParam: 1,
		getNextPageParam: (last: HistoryPage, allPages: HistoryPage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchHistoryPage(pageParam),
		enabled: ready,
	});
}

export function useClearWatchedHistory() {
	return useMutation({
		mutationFn: () => reelvault.me.clearWatchedHistory(),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.me, "history"] }));
			detach(invalidateWatchedStateCaches(queryClient));
		},
	});
}

export function useChangePassword() {
	return useMutation({
		mutationFn: (body: ChangePasswordRequest) => reelvault.me.changePassword(body),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.me, "sessions"] }));
		},
	});
}
