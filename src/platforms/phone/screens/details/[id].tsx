import { useMutation } from "@tanstack/react-query";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Heart from "lucide-react-native/icons/heart";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";

import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { castMembers, detailsHeroModel, playbackLoadFailure, watchableFileIds } from "@/common/features/details/details-logic";
import { useDetailsScreen } from "@/common/features/details/use-details-screen";
import { translateError } from "@/common/i18n/error-text";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { shareExternal } from "@/common/lib/open-external";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { showToast } from "@/common/lib/toast-store";
import { useBackOr } from "@/common/lib/use-back-or";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AddToPlaylistSheet } from "@/platforms/phone/ui/details/add-to-playlist";
import { CastSection } from "@/platforms/phone/ui/details/cast-section";
import { DetailsActions } from "@/platforms/phone/ui/details/details-actions";
import { DetailsBackdrop } from "@/platforms/phone/ui/details/details-backdrop";
import { DetailsOverview } from "@/platforms/phone/ui/details/details-overview";
import { DetailsRails } from "@/platforms/phone/ui/details/details-rails";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { NextUpControls, SeriesProgress } from "@/platforms/phone/ui/details/next-up-controls";
import { RatePopover } from "@/platforms/phone/ui/details/rate-popover";
import { SeasonEpisodes } from "@/platforms/phone/ui/details/season-episodes";
import { WatchedToggle } from "@/platforms/phone/ui/details/watched-toggle";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";

export default function DetailsScreen() {
	const {
		router,
		metadataId,
		serverUrl,
		details,
		mediaFiles,
		progress,
		smartPlay,
		rating,
		watchStatus,
		inDefaultList,
		playAllowed,
		playBlockedReason,
		downloadAllowed,
		downloadBlockedReason,
		similar,
		cast: castEntries,
		seasons,
		seasonsLoading,
		seasonsLoadFailed,
		retrySeasons,
		progressLoadFailed,
		retryProgress,
		mediaFilesLoadFailed,
		retryMediaFiles,
		castLoadFailed,
		retryCast,
		similarLoadFailed,
		retrySimilar,
		toggleWatchlist,
		ratingMutation,
		selectedSeasonIndex,
		setSelectedSeasonIndex,
	} = useDetailsScreen();
	const goBack = useBackOr("/(main)/home");
	const { data, isLoading, isError, refetch } = details;
	const downloadMutation = useMutation({
		mutationFn: async (mediaFileId: string) => {
			// No quality: the server owns the default preset.
			await reelvault.downloads.create({ mediaFileId });
		},
		onSuccess: () => {
			showToast(t().downloadsQueued(), "info");
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.downloads }));
		},
		onError: (error) => showToast(translateError(error), "error"),
	});
	const [overviewExpanded, setOverviewExpanded] = useState(false);
	const [ratePickerOpen, setRatePickerOpen] = useState(false);
	const [addToPlaylistOpen, setAddToPlaylistOpen] = useState(false);
	const { height: windowHeight } = useWindowDimensions();

	if (data === undefined) {
		return (
			<Screen scroll>
				<AppBar title={isError ? t().errorGeneric() : t().loadingGeneric()} onBack={goBack} />
				<QueryState
					loading={isLoading}
					failed={isError}
					onRetry={() => detach(refetch())}
					retryResetKey={metadataId}
					icon={CloudOff}
					skeleton={<SkeletonGrid rows={3} />}
				>
					{null}
				</QueryState>
			</Screen>
		);
	}

	const metadata = data;
	const hero = detailsHeroModel(metadata, mediaFiles, seasons, smartPlay, serverUrl, { backdropWidth: 1000, posterWidth: 300 });
	const playTarget = hero.playTarget;
	const cast = castMembers(castEntries);
	const ratingOptions = [
		{ value: 0, Icon: ThumbsDown, label: t().ratingDislike() },
		{ value: 1, Icon: ThumbsUp, label: t().ratingLike() },
		{ value: 2, Icon: Heart, label: t().ratingLove() },
	];

	const playFailure = playAllowed
		? playbackLoadFailure(playTarget.mediaFileId === undefined, progressLoadFailed, mediaFilesLoadFailed)
		: null;

	const play = (): void => {
		if (playAllowed && playTarget.mediaFileId !== undefined) router.push(`/player/${playTarget.mediaFileId}`);
	};

	const shareTitle = (): void => {
		detach(shareExternal({ title: metadata.title, message: metadata.title }));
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
				onBack={goBack}
			/>
			<DetailsActions
				resumeAvailable={playTarget.resumeFileId !== undefined}
				playDisabled={!playAllowed || playTarget.mediaFileId === undefined}
				onPlay={play}
				inWatchlist={inDefaultList}
				watchlistPending={toggleWatchlist.isPending}
				onToggleWatchlist={() => toggleWatchlist.mutate(inDefaultList)}
				rating={rating}
				onOpenRate={() => setRatePickerOpen(true)}
				onShare={shareTitle}
				onAddToPlaylist={() => setAddToPlaylistOpen(true)}
				downloadTarget={downloadAllowed ? playTarget.mediaFileId : undefined}
				downloadPending={downloadMutation.isPending}
				onDownload={(target) => downloadMutation.mutate(target)}
				watchedAction={
					<WatchedToggle
						metadataId={metadataId}
						fileIds={watchableFileIds(metadata, mediaFiles, seasons)}
						watchStatus={watchStatus}
						wholeSeries={metadata.type === "tv_show"}
					/>
				}
			/>
			<View style={detailsStyles.body}>
				{staleErrorVisible({ queryFailed: isError, hasData: true }) ? (
					<Stack gap="sm">
						<AppText variant="caption">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetch())} />
					</Stack>
				) : null}
				{playFailure !== null ? (
					<Stack gap="sm">
						<AppText variant="error">{playFailure === "blocked" ? t().detailsPlayLoadFailed() : t().errorGeneric()}</AppText>
						<AppButton
							label={t().retryButton()}
							variant="ghost"
							onPress={() => {
								detach(retryProgress());
								detach(retryMediaFiles());
							}}
						/>
					</Stack>
				) : null}
				{playBlockedReason !== undefined ? <AppText variant="error">{playBlockedReason}</AppText> : null}
				{downloadBlockedReason !== undefined ? <AppText variant="error">{downloadBlockedReason}</AppText> : null}
				<DetailsOverview
					metadata={metadata}
					expanded={overviewExpanded}
					onToggle={() => setOverviewExpanded((expanded) => !expanded)}
					onOpenGenre={(genre) => router.push({ pathname: `/genres/${genre.id}`, params: { name: genre.name } })}
				/>
				<SeasonEpisodes
					metadataType={metadata.type}
					progress={progress}
					seasons={seasons}
					loading={seasonsLoading}
					loadFailed={seasonsLoadFailed}
					onRetry={() => detach(retrySeasons())}
					selectedSeasonIndex={selectedSeasonIndex}
					onSelectSeason={setSelectedSeasonIndex}
					serverUrl={serverUrl}
					onOpenEpisode={(mediaFileId) => {
						if (playAllowed) router.push(`/player/${mediaFileId}`);
					}}
				/>
				<SeriesProgress metadataId={metadataId} metadataType={metadata.type} />
				<NextUpControls metadataId={metadataId} metadataType={metadata.type} />
				<CastSection
					cast={cast}
					serverUrl={serverUrl}
					loadFailed={castLoadFailed}
					onRetry={() => detach(retryCast())}
					onOpenPerson={(personId) => router.push(`/person/${personId}`)}
				/>
			</View>
			<DetailsRails
				metadata={metadata}
				similar={similar.data}
				similarLoadFailed={similarLoadFailed}
				onRetrySimilar={() => detach(retrySimilar())}
				serverUrl={serverUrl}
				metadataId={metadataId}
				onOpenDetails={(nextId) => router.push(`/details/${nextId}`)}
			/>
			{addToPlaylistOpen ? <AddToPlaylistSheet metadataId={metadataId} onClose={() => setAddToPlaylistOpen(false)} /> : null}
			{ratePickerOpen ? (
				<RatePopover
					options={ratingOptions}
					current={rating}
					busy={ratingMutation.isPending}
					onPick={(value) => {
						ratingMutation.mutate({ rating: value, current: rating });
						setRatePickerOpen(false);
					}}
					onClose={() => setRatePickerOpen(false)}
				/>
			) : null}
		</Screen>
	);
}
