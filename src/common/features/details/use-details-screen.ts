import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useDetailsView, useServerUrl, useSimilar, useToggleWatchlist } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

/**
 * Shared state of the details screens: the route id, the details/similar
 * queries, watchlist and rating mutations (one cache-invalidation source) and
 * the selected season. Phone and TV render it differently.
 */
export function useDetailsScreen() {
	const router = useRouter();
	const { id } = useLocalSearchParams<{ id: string }>();
	const metadataId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const details = useDetailsView(metadataId);
	const similar = useSimilar(metadataId);
	const toggleWatchlist = useToggleWatchlist(metadataId);
	const ratingMutation = useMutation({
		mutationFn: async ({ rating, current }: { rating: number; current: number | null }) => {
			if (current === rating) {
				await reelvault.me.deleteRating(metadataId);
			} else {
				await reelvault.me.rate({ metadataId, rating });
			}
		},
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(metadataId) }));
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const [selectedSeasonIndex, setSelectedSeasonIndex] = useState(0);

	return { router, metadataId, serverUrl, details, similar, toggleWatchlist, ratingMutation, selectedSeasonIndex, setSelectedSeasonIndex };
}
