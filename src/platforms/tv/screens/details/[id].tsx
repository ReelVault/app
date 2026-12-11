import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, type ListRenderItem, StyleSheet, useWindowDimensions, View } from "react-native";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import { castMembers, detailsHeroModel, resumePercent, watchableFileIds } from "@/common/features/details/details-logic";
import { useDetailsScreen } from "@/common/features/details/use-details-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { TvDetailsActions } from "@/platforms/tv/screens/details/tv-details-actions";
import { TvCastShelf } from "@/platforms/tv/screens/details/tv-details-cast";
import { TvEpisodesShelf } from "@/platforms/tv/screens/details/tv-details-episodes";
import { TvDetailsHero } from "@/platforms/tv/screens/details/tv-details-hero";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvShelf, type TvShelfProps } from "@/platforms/tv/ui/tv-shelf";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

type TvDetailsSection = "episodes" | "cast" | "similar";
type DetailsScreen = ReturnType<typeof useDetailsScreen>;
type DetailsData = NonNullable<DetailsScreen["details"]["data"]>;

const SECTION_PADDING_TOP = 32;
const HERO_HEIGHT_RATIO = 0.68;
const EMPTY_SECTIONS: readonly TvDetailsSection[] = [];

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
	const scrollRef = useRef<FlatList<TvDetailsSection>>(null);
	const sectionTops = useRef<Partial<Record<TvDetailsSection, number>>>({});
	const lastSectionRef = useRef<TvDetailsSection | null>(null);

	const recordSectionTop = useCallback((section: TvDetailsSection, top: number) => {
		sectionTops.current[section] = top;
	}, []);

	const focusSection = useCallback((section: TvDetailsSection) => {
		if (lastSectionRef.current === section) return;
		const top = sectionTops.current[section];
		if (top === undefined) return;
		lastSectionRef.current = section;
		scrollRef.current?.scrollToOffset({ offset: Math.max(0, top - tvMetrics.safeTop), animated: false });
	}, []);

	return { scrollRef, recordSectionTop, focusSection };
}

const SimilarSection = memo(function SimilarSection({ title, items, shape, onSelect, onFocusItem, paddingLeft }: TvShelfProps): ReactNode {
	return <TvShelf title={title} items={items} shape={shape} onSelect={onSelect} onFocusItem={onFocusItem} paddingLeft={paddingLeft} />;
});

function TvDetailsBody({ screen, data }: { screen: DetailsScreen; data: DetailsData }): ReactNode {
	const { router, metadataId, serverUrl, similar, toggleWatchlist, ratingMutation, selectedSeasonIndex, setSelectedSeasonIndex } = screen;
	const { height: windowHeight } = useWindowDimensions();
	const { scrollRef, recordSectionTop, focusSection } = useSectionScroll();
	const { metadata, userState } = data;
	const hero = useMemo(
		() => detailsHeroModel(data, serverUrl, { backdropWidth: 1280, posterWidth: 400, seriesLabel: t().metaSeries() }),
		[data, serverUrl],
	);
	const similarItems = useMemo(() => (similar.data?.data ?? []).map((item) => toCardItem(serverUrl, item)), [similar.data, serverUrl]);
	const cast = useMemo(() => castMembers(metadata.cast), [metadata.cast]);
	const watchableIds = useMemo(() => watchableFileIds(data), [data]);
	const sectionKeys = useMemo<readonly TvDetailsSection[]>(
		() => (metadata.type === "tv_show" ? ["episodes", "cast", "similar"] : ["cast", "similar"]),
		[metadata.type],
	);
	const [sectionsReady, setSectionsReady] = useState(false);
	useEffect(() => {
		const frame = requestAnimationFrame(() => setSectionsReady(true));
		return () => cancelAnimationFrame(frame);
	}, []);
	const onOpenEpisode = useCallback((mediaFileId: string) => router.push(`/player/${mediaFileId}`), [router]);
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
						seasons={data.seasons}
						selectedSeasonIndex={selectedSeasonIndex}
						onSelectSeason={setSelectedSeasonIndex}
						progress={userState.progress}
						serverUrl={serverUrl}
						onOpenEpisode={onOpenEpisode}
						onFocusSection={onFocusEpisodes}
					/>
				);
			}
			if (section === "cast") {
				return <TvCastShelf cast={cast} serverUrl={serverUrl} onOpenPerson={onOpenPerson} onFocusSection={onFocusCast} />;
			}
			return <SimilarSection title={t().detailsSimilar()} items={similarItems} onSelect={onSelectSimilar} onFocusItem={onFocusSimilar} />;
		},
		[
			data.seasons,
			selectedSeasonIndex,
			setSelectedSeasonIndex,
			userState.progress,
			serverUrl,
			onOpenEpisode,
			onFocusEpisodes,
			cast,
			onOpenPerson,
			onFocusCast,
			similarItems,
			onSelectSimilar,
			onFocusSimilar,
		],
	);
	const renderItem = useCallback<ListRenderItem<TvDetailsSection>>(
		({ item }) => (
			<View style={styles.section} onLayout={(event) => recordSectionTop(item, event.nativeEvent.layout.y)}>
				{renderSection(item)}
			</View>
		),
		[renderSection, recordSectionTop],
	);

	return (
		<View style={styles.root}>
			<FlatList
				ref={scrollRef}
				data={sectionsReady ? sectionKeys : EMPTY_SECTIONS}
				keyExtractor={(section) => section}
				showsVerticalScrollIndicator={false}
				contentContainerStyle={styles.content}
				initialNumToRender={2}
				maxToRenderPerBatch={2}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				ListHeaderComponent={
					<TvDetailsHero
						height={Math.round(windowHeight * HERO_HEIGHT_RATIO)}
						backdropUrl={hero.backdropOrPosterUrl}
						title={metadata.title}
						rating={hero.ratingLabel}
						metaParts={hero.metaParts}
						overview={metadata.overview ?? t().detailsNoDescription()}
					>
						<TvDetailsActions
							metadataId={metadataId}
							watchableFileIds={watchableIds}
							resumeAvailable={hero.playTarget.resumeFileId !== undefined}
							playDisabled={hero.playTarget.mediaFileId === undefined}
							progressPercent={
								hero.playTarget.resumeFileId !== undefined ? resumePercent(userState.progress, hero.playTarget.resumeFileId) : 0
							}
							onPlay={() => {
								if (hero.playTarget.mediaFileId !== undefined) router.push(`/player/${hero.playTarget.mediaFileId}`);
							}}
							inWatchlist={userState.inWatchlist}
							watchlistPending={toggleWatchlist.isPending}
							onToggleWatchlist={() => toggleWatchlist.mutate(userState.inWatchlist)}
							rating={userState.rating}
							ratingPending={ratingMutation.isPending}
							onPickRating={(value) => ratingMutation.mutate({ rating: value, current: userState.rating })}
						/>
					</TvDetailsHero>
				}
				renderItem={renderItem}
			/>
		</View>
	);
}

export default function TvDetailsScreen() {
	const screen = useDetailsScreen();
	const { data, isError, refetch } = screen.details;

	if (data === undefined) {
		return (
			<View style={styles.message}>
				<TvText variant="heading">{isError ? t().errorGeneric() : t().loadingGeneric()}</TvText>
				{isError ? <TvButton label={t().retryButton()} primary onPress={() => detach(refetch())} /> : null}
			</View>
		);
	}

	return <TvDetailsBody screen={screen} data={data} />;
}
