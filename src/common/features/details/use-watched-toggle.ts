import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

/**
 * Watch state of one title and the bulk mutation that flips it. Phone and TV
 * render it with their own action primitive, but the cache keys and
 * invalidations must stay identical.
 */
export function useWatchedToggle(metadataId: string, fileIds: string[]) {
	const watchedQuery = useQuery({
		queryKey: ["watched", metadataId],
		queryFn: async () => {
			const page = await reelvault.me.getWatchedHistory({ metadataId, limit: 1 });

			return page.data.length > 0;
		},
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
	const watched = watchedQuery.data ?? null;

	return {
		watched,
		pending: watchMutation.isPending,
		toggle: () => {
			if (watched !== null) watchMutation.mutate(!watched);
		},
	};
}
