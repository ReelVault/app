import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { useDetailsView, useServerUrl, useSimilar, useToggleWatchlist } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";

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
