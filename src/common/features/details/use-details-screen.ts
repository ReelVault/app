import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ratingOperationKey } from "@/common/api/mutation-outbox";
import { withProgressRating } from "@/common/api/optimistic-updates";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useAppMutation } from "@/common/api/use-app-mutation";
import {
	type DetailsProgressData,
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
import { titleActionGates } from "@/common/features/details/details-logic";
import { useViewer } from "@/common/features/viewer/use-viewer";
import { translateActionCode } from "@/common/i18n/error-text";

/**
 * Shared state of the details screens: the route id, the details/similar
 * queries, watchlist and rating mutations (one cache-invalidation source) and
 * the selected season. Phone and TV render it differently.
 */
function desiredRating({ rating, current }: { rating: number; current: number | null }): number | null {
	return current === rating ? null : rating;
}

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
	// The provider client active when the rating mutation runs, so its
	// optimistic write and rollback stay in that identity's cache across a switch.
	const client = useQueryClient();
	const progressKey = [...queryKeys.details(metadataId), "progress"];
	const ratingMutation = useAppMutation<
		void,
		{ rating: number; current: number | null },
		{ previousProgress: DetailsProgressData | undefined }
	>({
		mutationFn: async (variables: { rating: number; current: number | null }) => {
			const desired = desiredRating(variables);
			if (desired === null) {
				await reelvault.me.deleteRating(metadataId);
			} else {
				await reelvault.me.rate(metadataId, { rating: desired });
			}
		},
		outbox: (variables) => ({
			key: ratingOperationKey(metadataId),
			kind: "rating",
			payload: { metadataId, rating: desiredRating(variables) },
		}),
		onMutate: async (variables) => {
			await client.cancelQueries({ queryKey: progressKey });
			const previousProgress = client.getQueryData<DetailsProgressData>(progressKey);
			const optimistic = withProgressRating(previousProgress, desiredRating(variables));
			if (optimistic !== undefined) client.setQueryData(progressKey, optimistic);
			return { previousProgress };
		},
		onError: (_error, _variables, context) => {
			if (context?.previousProgress !== undefined) client.setQueryData(progressKey, context.previousProgress);
		},
		invalidateOnSettled: [progressKey],
	});
	const [selectedSeasonIndex, setSelectedSeasonIndex] = useState(0);

	const detailsState = details.data?.state;
	const { capability } = useViewer();
	const gates = titleActionGates(details.data?.actions, capability("downloads"));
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
		inDefaultList: detailsState?.inDefaultList ?? false,
		playAllowed: gates.play.allowed,
		playBlockedReason: gates.play.allowed ? undefined : translateActionCode(gates.play.code),
		downloadAllowed: gates.download.allowed,
		downloadBlockedReason: gates.download.allowed ? undefined : translateActionCode(gates.download.code),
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
