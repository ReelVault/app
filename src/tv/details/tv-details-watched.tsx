import { useMutation, useQuery } from "@tanstack/react-query";
import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvActionPill } from "@/tv/details/tv-action-pill";

export function TvWatchedButton({ metadataId, fileIds }: { metadataId: string; fileIds: string[] }): ReactNode {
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
	if (watched === null || fileIds.length === 0) return null;
	return (
		<TvActionPill
			label={watched ? t().detailsUnwatchAction() : t().detailsWatchedAction()}
			icon={CircleCheck}
			active={watched}
			disabled={watchMutation.isPending}
			onPress={() => watchMutation.mutate(!watched)}
		/>
	);
}
