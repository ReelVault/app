import { useMutation, useQuery } from "@tanstack/react-query";
import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { ActionItem } from "@/components/details/details-actions";
import { showToast } from "@/components/ui/toast-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

export function WatchedToggle({ metadataId, fileIds }: { metadataId: string; fileIds: string[] }): ReactNode {
	const { colors } = useTheme();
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
		<ActionItem
			icon={<CircleCheck size={iconSize.lg} color={watched ? colors.accent : colors.textPrimary} />}
			label={watched ? t().detailsUnwatchAction() : t().detailsWatchedAction()}
			active={watched}
			disabled={watchMutation.isPending}
			onPress={() => watchMutation.mutate(!watched)}
		/>
	);
}
