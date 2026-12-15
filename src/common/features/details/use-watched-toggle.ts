import type { MetadataState } from "@reelvault/sdk/common";
import { useQueryClient } from "@tanstack/react-query";
import { watchedOperationKey, watchedTitleOperationKey } from "@/common/api/mutation-outbox";
import { withWatchedState } from "@/common/api/optimistic-updates";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useAppMutation } from "@/common/api/use-app-mutation";
import { type DetailsMetadata, type WatchedToggleLabelKey, watchedToggleModel } from "@/common/features/details/details-logic";
import { chunkWatchableFileIds, fetchWatchableFileIds } from "@/common/features/details/watchable-files";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";

function labelFor(labelKey: WatchedToggleLabelKey): string {
	if (labelKey === "detailsWatchedAction") return t().detailsWatchedAction();
	if (labelKey === "detailsMarkAllWatched") return t().detailsMarkAllWatched();
	return t().detailsUnwatchAction();
}

/**
 * Watch state of one title and the bulk mutation that flips it, driven by the
 * server aggregate status (a series is watched only when every episode is).
 * Phone and TV render it with their own action primitive, but the cache keys
 * and invalidations must stay identical. A series resolves every media file id
 * lazily when toggled (and replays that way from the outbox), so the details
 * screen never loads the whole episode tree just for this action.
 */
export function useWatchedToggle(
	metadataId: string,
	fileIds: string[],
	watchStatus: MetadataState["status"] | undefined,
	wholeSeries = false,
) {
	// The provider client active when the mutation runs, so the optimistic
	// write and its rollback stay in that identity's cache across a switch.
	const client = useQueryClient();
	const detailsKey = queryKeys.details(metadataId);
	const progressKey = [...detailsKey, "progress"];
	const action = watchedToggleModel(watchStatus, wholeSeries);
	const watchMutation = useAppMutation<void, boolean, { previousDetails: DetailsMetadata | undefined }>({
		mutationFn: async (watched: boolean) => {
			const ids = wholeSeries ? await fetchWatchableFileIds(metadataId, reelvault) : fileIds;
			if (ids.length === 0) return;
			await Promise.all(
				chunkWatchableFileIds(ids).map(async (chunk) => {
					if (watched) await reelvault.me.bulkCreateWatchedHistory(chunk);
					else await reelvault.me.bulkDeleteWatchedHistory(chunk);
				}),
			);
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
			await client.cancelQueries({ queryKey: detailsKey, exact: true });
			const previousDetails = client.getQueryData<DetailsMetadata>(detailsKey);
			const optimistic = withWatchedState(previousDetails, watched);
			if (optimistic !== undefined) client.setQueryData(detailsKey, optimistic);
			return { previousDetails };
		},
		onError: (_error, _variables, context) => {
			if (context?.previousDetails !== undefined) client.setQueryData(detailsKey, context.previousDetails);
		},
		invalidateOnSettled: [progressKey, queryKeys.continueWatching],
		onSettled: () => {
			detach(client.invalidateQueries({ queryKey: detailsKey, exact: true }));
		},
	});
	const watched = action?.active ?? null;

	return {
		watched,
		label: action === null ? null : labelFor(action.labelKey),
		pending: watchMutation.isPending,
		toggle: () => {
			if (action !== null) watchMutation.mutate(action.intent === "mark");
		},
	};
}
