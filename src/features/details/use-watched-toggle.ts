import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";

/**
 * Watch state of one title and the bulk mutation that flips it. Phone and TV
 * render it with their own action primitive, but the cache keys and
 * invalidations must stay identical.
 */
export function useWatchedToggle(metadataId: string, fileIds: string[]) {
	const watchedQuery = useQuery({
		queryKey: ["watched", metadataId],
		queryFn: () => reelvault.me.isWatched(metadataId),
	});
	const watchMutation = useMutation({
		mutationFn: async (watched: boolean) => {
			await reelvault.me.setWatchStateBulk({ mediaFileIds: fileIds, watched });
		},
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: ["watched", metadataId] }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(metadataId) }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const watched = watchedQuery.data?.watched ?? null;

	return {
		watched,
		pending: watchMutation.isPending,
		toggle: () => {
			if (watched !== null) watchMutation.mutate(!watched);
		},
	};
}
