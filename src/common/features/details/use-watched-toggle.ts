import { useQueryClient } from "@tanstack/react-query";
import { watchedOperationKey, watchedTitleOperationKey } from "@/common/api/mutation-outbox";
import { withProgressWatched } from "@/common/api/optimistic-updates";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useAppMutation } from "@/common/api/use-app-mutation";
import type { DetailsProgressData } from "@/common/features/browse/hooks";
import { fetchWatchableFileIds } from "@/common/features/details/watchable-files";

/**
 * Watch state of one title and the bulk mutation that flips it. Phone and TV
 * render it with their own action primitive, but the cache keys and
 * invalidations must stay identical. A series resolves every media file id
 * lazily when toggled (and replays that way from the outbox), so the details
 * screen never loads the whole episode tree just for this action.
 */
export function useWatchedToggle(metadataId: string, fileIds: string[], isWatched: boolean | undefined, wholeSeries = false) {
	// The provider client active when the mutation runs, so the optimistic
	// write and its rollback stay in that identity's cache across a switch.
	const client = useQueryClient();
	const progressKey = [...queryKeys.details(metadataId), "progress"];
	const watchMutation = useAppMutation<void, boolean, { previousProgress: DetailsProgressData | undefined }>({
		mutationFn: async (watched: boolean) => {
			const ids = wholeSeries ? await fetchWatchableFileIds(metadataId, reelvault) : fileIds;
			if (ids.length === 0) return;
			if (watched) await reelvault.me.bulkCreateWatchedHistory(ids);
			else await reelvault.me.bulkDeleteWatchedHistory(ids);
		},
		outbox: (watched) =>
			wholeSeries
				? {
						key: watchedTitleOperationKey(metadataId),
						kind: "watched",
						payload: { metadataId, watched },
					}
				: {
						key: watchedOperationKey(fileIds),
						kind: "watched",
						payload: { ids: fileIds, watched },
					},
		onMutate: async (watched) => {
			await client.cancelQueries({ queryKey: progressKey });
			const previousProgress = client.getQueryData<DetailsProgressData>(progressKey);
			const optimistic = withProgressWatched(previousProgress, watched);
			if (optimistic !== undefined) client.setQueryData(progressKey, optimistic);
			return { previousProgress };
		},
		onError: (_error, _variables, context) => {
			if (context?.previousProgress !== undefined) client.setQueryData(progressKey, context.previousProgress);
		},
		invalidateOnSettled: [progressKey, queryKeys.continueWatching],
	});
	const watched = isWatched ?? null;

	return {
		watched,
		pending: watchMutation.isPending,
		toggle: () => {
			if (watched !== null) watchMutation.mutate(!watched);
		},
	};
}
