import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Heart from "lucide-react-native/icons/heart";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import { useState } from "react";
import { Share, useWindowDimensions, View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { CastSection } from "@/components/details/cast-section";
import { DetailsActions } from "@/components/details/details-actions";
import { DetailsBackdrop } from "@/components/details/details-backdrop";
import { DetailsOverview } from "@/components/details/details-overview";
import { DetailsRails } from "@/components/details/details-rails";
import { detailsStyles } from "@/components/details/details-styles";
import { NextUpControls, SeriesProgress } from "@/components/details/next-up-controls";
import { RatePopover } from "@/components/details/rate-popover";
import { SeasonEpisodes } from "@/components/details/season-episodes";
import { WatchedToggle } from "@/components/details/watched-toggle";
import { AppBar } from "@/components/ui/app-bar";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { showToast } from "@/components/ui/toast-store";
import { useDetailsView, useServerUrl, useSimilar, useToggleWatchlist } from "@/features/browse/hooks";
import { castMembers, formatRuntime, watchableFileIds } from "@/features/details/details-logic";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { pickImageUrl, resolveImageUrl } from "@/lib/media-images";

export default function DetailsScreen() {
	const router = useRouter();
	const { id } = useLocalSearchParams<{ id: string }>();
	const metadataId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const { data, isLoading, isError, refetch } = useDetailsView(metadataId);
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
	const downloadMutation = useMutation({
		mutationFn: async (mediaFileId: string) => {
			await reelvault.downloads.prepare({ mediaFileId, quality: "720p-mobile" });
		},
		onSuccess: () => {
			showToast(t().downloadsQueued(), "info");
			detach(queryClient.invalidateQueries({ queryKey: ["downloads", "mine"] }));
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const [selectedSeasonIndex, setSelectedSeasonIndex] = useState(0);
	const [overviewExpanded, setOverviewExpanded] = useState(false);
	const [ratePickerOpen, setRatePickerOpen] = useState(false);
	const { height: windowHeight } = useWindowDimensions();

	if (data === undefined) {
		return (
			<Screen scroll>
				<AppBar title={isError ? t().errorGeneric() : t().loadingGeneric()} onBack={() => router.back()} />
				<QueryState
					loading={isLoading}
					failed={isError}
					onRetry={() => detach(refetch())}
					icon={CloudOff}
					skeleton={<SkeletonGrid rows={3} />}
				>
					{null}
				</QueryState>
			</Screen>
		);
	}

	const { metadata, userState, smartPlay } = data;
	const backdrop = metadata.images.find((image) => image.data !== null && image.imageType === "backdrop");
	const backdropUrl =
		backdrop?.data !== undefined && backdrop.data !== null ? resolveImageUrl(serverUrl, backdrop.data.id, { width: 1000 }) : undefined;
	const posterUrl = pickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: 300 });
	const year = metadata.releaseDate.slice(0, 4);
	const firstDuration = data.mediaFiles.at(0)?.duration ?? null;
	const durationMinutes = firstDuration !== null && firstDuration >= 60 ? Math.round(firstDuration / 60) : null;
	const durationLabel = formatRuntime(durationMinutes);
	const playableFile = data.mediaFiles.find((file) => file.isDefault) ?? data.mediaFiles.at(0);
	const cast = castMembers(metadata.cast);
	const ratingOptions = [
		{ value: 0, Icon: ThumbsDown, label: t().ratingDislike() },
		{ value: 1, Icon: ThumbsUp, label: t().ratingLike() },
		{ value: 2, Icon: Heart, label: t().ratingLove() },
	];

	const play = (): void => {
		const mediaFileId = smartPlay?.mediaFileId ?? playableFile?.id;
		if (mediaFileId !== undefined) router.push(`/player/${mediaFileId}`);
	};

	const shareTitle = (): void => {
		detach(Share.share({ title: metadata.title, message: metadata.title }));
	};

	return (
		<Screen scroll bleed>
			<DetailsBackdrop
				metadata={metadata}
				year={year}
				durationMinutes={durationMinutes}
				durationLabel={durationLabel}
				backdropUrl={backdropUrl}
				posterUrl={posterUrl}
				windowHeight={windowHeight}
				onBack={() => router.back()}
			/>
			<DetailsActions
				resumeAvailable={smartPlay !== null && smartPlay.type !== "new"}
				playDisabled={smartPlay === null && playableFile === undefined}
				onPlay={play}
				inWatchlist={userState.inWatchlist}
				watchlistPending={toggleWatchlist.isPending}
				onToggleWatchlist={() => toggleWatchlist.mutate(userState.inWatchlist)}
				rating={userState.rating}
				onOpenRate={() => setRatePickerOpen(true)}
				onShare={shareTitle}
				downloadTarget={smartPlay?.mediaFileId ?? playableFile?.id}
				downloadPending={downloadMutation.isPending}
				onDownload={(target) => downloadMutation.mutate(target)}
				watchedAction={<WatchedToggle metadataId={metadataId} fileIds={watchableFileIds(data)} />}
			/>
			<View style={detailsStyles.body}>
				<DetailsOverview
					metadata={metadata}
					expanded={overviewExpanded}
					onToggle={() => setOverviewExpanded((expanded) => !expanded)}
					onOpenGenre={(genreId) => router.push(`/genres/${genreId}`)}
				/>
				<SeasonEpisodes
					data={data}
					selectedSeasonIndex={selectedSeasonIndex}
					onSelectSeason={setSelectedSeasonIndex}
					serverUrl={serverUrl}
					onOpenEpisode={(mediaFileId) => router.push(`/player/${mediaFileId}`)}
				/>
				<SeriesProgress metadataId={metadataId} metadataType={metadata.type} />
				<NextUpControls metadataId={metadataId} metadataType={metadata.type} />
				<CastSection cast={cast} serverUrl={serverUrl} onOpenPerson={(personId) => router.push(`/person/${personId}`)} />
			</View>
			<DetailsRails
				data={data}
				similar={similar.data}
				serverUrl={serverUrl}
				metadataId={metadataId}
				onOpenDetails={(nextId) => router.push(`/details/${nextId}`)}
			/>
			{ratePickerOpen ? (
				<RatePopover
					options={ratingOptions}
					current={userState.rating}
					busy={ratingMutation.isPending}
					onPick={(value) => {
						ratingMutation.mutate({ rating: value, current: userState.rating });
						setRatePickerOpen(false);
					}}
					onClose={() => setRatePickerOpen(false)}
				/>
			) : null}
		</Screen>
	);
}
