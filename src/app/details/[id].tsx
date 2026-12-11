import { useMutation } from "@tanstack/react-query";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Heart from "lucide-react-native/icons/heart";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import { useState } from "react";
import { Share, useWindowDimensions, View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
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
import { castMembers, detailsHeroModel, watchableFileIds } from "@/features/details/details-logic";
import { useDetailsScreen } from "@/features/details/use-details-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";

export default function DetailsScreen() {
	const { router, metadataId, serverUrl, details, similar, toggleWatchlist, ratingMutation, selectedSeasonIndex, setSelectedSeasonIndex } =
		useDetailsScreen();
	const { data, isLoading, isError, refetch } = details;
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

	const { metadata, userState } = data;
	const hero = detailsHeroModel(data, serverUrl, { backdropWidth: 1000, posterWidth: 300 });
	const playTarget = hero.playTarget;
	const cast = castMembers(metadata.cast);
	const ratingOptions = [
		{ value: 0, Icon: ThumbsDown, label: t().ratingDislike() },
		{ value: 1, Icon: ThumbsUp, label: t().ratingLike() },
		{ value: 2, Icon: Heart, label: t().ratingLove() },
	];

	const play = (): void => {
		if (playTarget.mediaFileId !== undefined) router.push(`/player/${playTarget.mediaFileId}`);
	};

	const shareTitle = (): void => {
		detach(Share.share({ title: metadata.title, message: metadata.title }));
	};

	return (
		<Screen scroll bleed>
			<DetailsBackdrop
				metadata={metadata}
				year={hero.year}
				durationMinutes={hero.durationMinutes}
				durationLabel={hero.durationLabel}
				backdropUrl={hero.backdropUrl}
				posterUrl={hero.posterUrl}
				windowHeight={windowHeight}
				onBack={() => router.back()}
			/>
			<DetailsActions
				resumeAvailable={playTarget.resumeFileId !== undefined}
				playDisabled={playTarget.mediaFileId === undefined}
				onPlay={play}
				inWatchlist={userState.inWatchlist}
				watchlistPending={toggleWatchlist.isPending}
				onToggleWatchlist={() => toggleWatchlist.mutate(userState.inWatchlist)}
				rating={userState.rating}
				onOpenRate={() => setRatePickerOpen(true)}
				onShare={shareTitle}
				downloadTarget={playTarget.mediaFileId}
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
