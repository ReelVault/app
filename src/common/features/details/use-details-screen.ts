import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import {
	useCast,
	useDetails,
	useDetailsMediaFiles,
	useDetailsProgress,
	useDetailsSeasons,
	useServerUrl,
	useSimilar,
	useToggleWatchlist,
} from "@/common/features/browse/hooks";
import type { DetailsCast, DetailsMediaFile, DetailsSeasons } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

/**
 * Shared state of the details screens: the route id, the details/similar
 * queries, watchlist and rating mutations (one cache-invalidation source) and
 * the selected season. Phone and TV render it differently.
 */
const NO_CAST: DetailsCast = [];
const NO_SEASONS: DetailsSeasons = [];
const NO_MEDIA_FILES: DetailsMediaFile[] = [];

export function useDetailsScreen() {
	const router = useRouter();
	const { id } = useLocalSearchParams<{ id: string }>();
	const metadataId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const details = useDetails(metadataId);
	const metadataType = details.data?.type;
	const progressQuery = useDetailsProgress(metadataId);
	const mediaFilesQuery = useDetailsMediaFiles(metadataId, metadataType);
	const similar = useSimilar(metadataId);
	const castQuery = useCast(metadataId);
	const seasonsQuery = useDetailsSeasons(metadataId, metadataType);
	const { refetch: refetchSeasons } = seasonsQuery;
	const retrySeasons = useCallback((): Promise<unknown> => refetchSeasons(), [refetchSeasons]);
	const { refetch: refetchProgress } = progressQuery;
	const retryProgress = useCallback((): Promise<unknown> => refetchProgress(), [refetchProgress]);
	const { refetch: refetchMediaFiles } = mediaFilesQuery;
	const retryMediaFiles = useCallback((): Promise<unknown> => refetchMediaFiles(), [refetchMediaFiles]);
	const { refetch: refetchCast } = castQuery;
	const retryCast = useCallback((): Promise<unknown> => refetchCast(), [refetchCast]);
	const { refetch: refetchSimilar } = similar;
	const retrySimilar = useCallback((): Promise<unknown> => refetchSimilar(), [refetchSimilar]);
	const toggleWatchlist = useToggleWatchlist(metadataId);
	const ratingMutation = useMutation({
		mutationFn: async ({ rating, current }: { rating: number; current: number | null }) => {
			if (current === rating) {
				await reelvault.me.deleteRating(metadataId);
			} else {
				await reelvault.me.rate(metadataId, { rating });
			}
		},
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.details(metadataId), "progress"] }));
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const [selectedSeasonIndex, setSelectedSeasonIndex] = useState(0);

	const detailsState = details.data?.state;
	return {
		router,
		metadataId,
		serverUrl,
		details,
		mediaFiles: mediaFilesQuery.data ?? NO_MEDIA_FILES,
		progress: progressQuery.data?.progress,
		smartPlay: progressQuery.data?.smartPlay,
		rating: progressQuery.data?.rating ?? null,
		isWatched: progressQuery.data?.isWatched,
		inWatchlist: detailsState?.inWatchlist ?? false,
		similar,
		cast: castQuery.data ?? NO_CAST,
		seasons: seasonsQuery.data ?? NO_SEASONS,
		seasonsLoading: seasonsQuery.isLoading,
		seasonsLoadFailed: seasonsQuery.isError,
		retrySeasons,
		progressLoadFailed: progressQuery.isError,
		retryProgress,
		mediaFilesLoadFailed: mediaFilesQuery.isError,
		retryMediaFiles,
		castLoadFailed: castQuery.isError,
		retryCast,
		similarLoadFailed: similar.isError,
		retrySimilar,
		toggleWatchlist,
		ratingMutation,
		selectedSeasonIndex,
		setSelectedSeasonIndex,
	};
}
