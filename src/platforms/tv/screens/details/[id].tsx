import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, type ScrollViewInstance, StyleSheet, useWindowDimensions, View } from "react-native";

import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import {
	castMembers,
	detailsHeroModel,
	playbackLoadFailure,
	resumePercent,
	watchableFileIds,
} from "@/common/features/details/details-logic";
import { useDetailsScreen } from "@/common/features/details/use-details-screen";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";
import { TvDetailsActions } from "@/platforms/tv/screens/details/tv-details-actions";
import { TvCastShelf } from "@/platforms/tv/screens/details/tv-details-cast";
import { TvEpisodesShelf } from "@/platforms/tv/screens/details/tv-details-episodes";
import { TvDetailsHero } from "@/platforms/tv/screens/details/tv-details-hero";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { useRailHero } from "@/platforms/tv/ui/tv-rail-store";
import { TvShelf, type TvShelfProps } from "@/platforms/tv/ui/tv-shelf";
import { TvText } from "@/platforms/tv/ui/tv-text";

type TvDetailsSection = "episodes" | "cast" | "similar";
type DetailsScreen = ReturnType<typeof useDetailsScreen>;
type DetailsData = NonNullable<DetailsScreen["details"]["data"]>;

const SECTION_PADDING_TOP = tvSize(32);

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: tvColors.background,
	},
	message: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: tvMetrics.gap,
		backgroundColor: tvColors.background,
	},
	content: {
		paddingBottom: tvMetrics.safeBottom * 2,
	},
	section: {
		paddingTop: SECTION_PADDING_TOP,
	},
});

function useSectionScroll() {
	const scrollRef = useRef<ScrollViewInstance>(null);
	const sectionTops = useRef<Partial<Record<TvDetailsSection, number>>>({});
	const reportRailHero = useRailHero();

	const recordSectionTop = useCallback((section: TvDetailsSection, top: number) => {
		sectionTops.current[section] = top;
	}, []);

	const focusSection = useCallback(
		(section: TvDetailsSection) => {
			const top = sectionTops.current[section];
			if (top === undefined) return;
			reportRailHero(false);
			scrollRef.current?.scrollTo({ y: Math.max(0, top - tvMetrics.safeTop), animated: false });
		},
		[reportRailHero],
	);

	const scrollToTop = useCallback(() => {
		reportRailHero(true);
		scrollRef.current?.scrollTo({ y: 0, animated: true });
	}, [reportRailHero]);

	return { scrollRef, recordSectionTop, focusSection, scrollToTop };
}

const SimilarSection = memo(function SimilarSection({ title, items, shape, onSelect, onFocusItem, paddingLeft }: TvShelfProps): ReactNode {
	return <TvShelf title={title} items={items} shape={shape} onSelect={onSelect} onFocusItem={onFocusItem} paddingLeft={paddingLeft} />;
});

function TvDetailsBody({ screen, data }: { screen: DetailsScreen; data: DetailsData }): ReactNode {
	const {
		router,
		metadataId,
		serverUrl,
		mediaFiles,
		progress,
		smartPlay,
		rating,
		watchStatus,
		inDefaultList,
		playAllowed,
		playBlockedReason,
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
	} = screen;
	const { height: windowHeight } = useWindowDimensions();
	const { scrollRef, recordSectionTop, focusSection, scrollToTop } = useSectionScroll();
	const metadata = data;
	const hero = useMemo(
		() =>
			detailsHeroModel(metadata, mediaFiles, seasons, smartPlay, serverUrl, {
				backdropWidth: 1280,
				posterWidth: 400,
				seriesLabel: t().metaSeries(),
			}),
		[metadata, mediaFiles, seasons, smartPlay, serverUrl],
	);
	const similarItems = useMemo(() => (similar.data?.data ?? []).map((item) => toCardItem(serverUrl, item)), [similar.data, serverUrl]);
	const cast = useMemo(() => castMembers(castEntries), [castEntries]);
	const watchableIds = useMemo(() => watchableFileIds(metadata, mediaFiles, seasons), [metadata, mediaFiles, seasons]);
	const sectionKeys = useMemo<readonly TvDetailsSection[]>(
		() => (metadata.type === "tv_show" ? ["episodes", "cast", "similar"] : ["cast", "similar"]),
		[metadata.type],
	);
	const [sectionsReady, setSectionsReady] = useState(false);
	useEffect(() => {
		const frame = requestAnimationFrame(() => setSectionsReady(true));
		return () => cancelAnimationFrame(frame);
	}, []);
	const onOpenEpisode = useCallback(
		(mediaFileId: string) => {
			if (playAllowed) router.push(`/player/${mediaFileId}`);
		},
		[playAllowed, router],
	);
	const onRetrySeasons = useCallback(() => detach(retrySeasons()), [retrySeasons]);
	const onRetryCast = useCallback(() => detach(retryCast()), [retryCast]);
	const onRetrySimilar = useCallback(() => detach(retrySimilar()), [retrySimilar]);
	const onRetryPlay = useCallback(() => {
		detach(retryProgress());
		detach(retryMediaFiles());
	}, [retryProgress, retryMediaFiles]);
	const refetchDetails = screen.details.refetch;
	const onRetryDetails = useCallback(() => detach(refetchDetails()), [refetchDetails]);
	const onOpenPerson = useCallback((personId: string) => router.push(`/person/${personId}`), [router]);
	const onFocusEpisodes = useCallback(() => focusSection("episodes"), [focusSection]);
	const onFocusCast = useCallback(() => focusSection("cast"), [focusSection]);
	const onFocusSimilar = useCallback(() => focusSection("similar"), [focusSection]);
	const onSelectSimilar = useCallback((card: MediaCardModel) => router.push(`/details/${card.id}`), [router]);

	const renderSection = useCallback(
		(section: TvDetailsSection): ReactNode => {
			if (section === "episodes") {
				return (
					<TvEpisodesShelf
						seasons={seasons}
						loading={seasonsLoading}
						loadFailed={seasonsLoadFailed}
						onRetry={onRetrySeasons}
						selectedSeasonIndex={selectedSeasonIndex}
						onSelectSeason={setSelectedSeasonIndex}
						progress={progress}
						serverUrl={serverUrl}
						onOpenEpisode={onOpenEpisode}
						onFocusSection={onFocusEpisodes}
					/>
				);
			}
			if (section === "cast") {
				return (
					<TvCastShelf
						cast={cast}
						serverUrl={serverUrl}
						loadFailed={castLoadFailed}
						onRetry={onRetryCast}
						onOpenPerson={onOpenPerson}
						onFocusSection={onFocusCast}
					/>
				);
			}
			if (similarLoadFailed && similar.data === undefined) {
				return (
					<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX, alignItems: "flex-start" }}>
						<TvText variant="heading">{t().detailsSimilar()}</TvText>
						<TvText variant="body">{t().errorGeneric()}</TvText>
						<TvButton label={t().retryButton()} primary onPress={onRetrySimilar} />
					</View>
				);
			}
			return (
				<View style={{ gap: tvMetrics.gap }}>
					{staleErrorVisible({ queryFailed: similarLoadFailed, hasData: similarItems.length > 0 }) ? (
						<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX, alignItems: "flex-start" }}>
							<TvText variant="caption" color={tvColors.danger}>
								{t().errorGeneric()}
							</TvText>
							<TvButton label={t().retryButton()} onPress={onRetrySimilar} />
						</View>
					) : null}
					<SimilarSection title={t().detailsSimilar()} items={similarItems} onSelect={onSelectSimilar} onFocusItem={onFocusSimilar} />
				</View>
			);
		},
		[
			seasons,
			seasonsLoading,
			seasonsLoadFailed,
			onRetrySeasons,
			selectedSeasonIndex,
			setSelectedSeasonIndex,
			progress,
			serverUrl,
			onOpenEpisode,
			onFocusEpisodes,
			cast,
			castLoadFailed,
			onRetryCast,
			onOpenPerson,
			onFocusCast,
			similar,
			similarLoadFailed,
			onRetrySimilar,
			similarItems,
			onSelectSimilar,
			onFocusSimilar,
		],
	);

	return (
		<View style={styles.root}>
			{/* A ScrollView keeps every section mounted: a virtualized list unmounts the focused row and sends D-pad focus back to the top. */}
			<ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
				<TvDetailsHero
					height={windowHeight}
					onFocusActions={scrollToTop}
					backdropUrl={hero.backdropOrPosterUrl}
					title={metadata.title}
					metaParts={hero.metaParts}
					overview={metadata.overview ?? t().detailsNoDescription()}
				>
					{staleErrorVisible({ queryFailed: screen.details.isError, hasData: true }) ? (
						<View style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
							<TvText variant="caption" color={tvColors.danger}>
								{t().errorGeneric()}
							</TvText>
							<TvButton label={t().retryButton()} onPress={onRetryDetails} />
						</View>
					) : null}
					<TvDetailsActions
						metadataId={metadataId}
						watchableFileIds={watchableIds}
						wholeSeries={metadata.type === "tv_show"}
						watchStatus={watchStatus}
						resumeAvailable={hero.playTarget.resumeFileId !== undefined}
						playDisabled={!playAllowed || hero.playTarget.mediaFileId === undefined}
						playBlockedReason={playBlockedReason}
						playbackFailure={
							playAllowed ? playbackLoadFailure(hero.playTarget.mediaFileId === undefined, progressLoadFailed, mediaFilesLoadFailed) : null
						}
						onRetryPlay={onRetryPlay}
						progressPercent={
							hero.playTarget.resumeFileId !== undefined && progress !== undefined
								? resumePercent(progress, hero.playTarget.resumeFileId)
								: 0
						}
						onPlay={() => {
							if (playAllowed && hero.playTarget.mediaFileId !== undefined) router.push(`/player/${hero.playTarget.mediaFileId}`);
						}}
						inWatchlist={inDefaultList}
						watchlistPending={toggleWatchlist.isPending}
						onToggleWatchlist={() => toggleWatchlist.mutate(inDefaultList)}
						rating={rating}
						ratingPending={ratingMutation.isPending}
						onPickRating={(value) => ratingMutation.mutate({ rating: value, current: rating })}
					/>
				</TvDetailsHero>
				{sectionsReady
					? sectionKeys.map((section) => (
							<View key={section} style={styles.section} onLayout={(event) => recordSectionTop(section, event.nativeEvent.layout.y)}>
								{renderSection(section)}
							</View>
						))
					: null}
			</ScrollView>
		</View>
	);
}

export default function TvDetailsScreen() {
	const screen = useDetailsScreen();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const { data, isLoading, isError, refetch } = screen.details;
	const showRetry = useRetryAfterFailure(
		isLoading,
		isError && data === undefined,
		retryResetKeyWithIdentity(screen.serverUrl, activeProfileId, screen.metadataId),
	);

	if (data === undefined) {
		return (
			<View style={styles.message}>
				<TvText variant="heading">{showRetry ? t().errorGeneric() : t().loadingGeneric()}</TvText>
				{showRetry ? <TvButton label={t().retryButton()} primary onPress={() => detach(refetch())} /> : null}
			</View>
		);
	}

	return <TvDetailsBody screen={screen} data={data} />;
}
