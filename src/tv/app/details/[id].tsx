import { type ReactNode, useCallback, useMemo, useRef } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { castMembers, formatRuntime, resolvePlayTarget, watchableFileIds } from "@/features/details/details-logic";
import { useDetailsScreen } from "@/features/details/use-details-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { pickImageUrl, resolveImageUrl, toCardItem } from "@/lib/media-images";
import { TvDetailsActions } from "@/tv/details/tv-details-actions";
import { TvCastShelf } from "@/tv/details/tv-details-cast";
import { TvEpisodesShelf } from "@/tv/details/tv-details-episodes";
import { TvDetailsHero } from "@/tv/details/tv-details-hero";
import { genreSummary, resumePercent } from "@/tv/details/tv-details-logic";
import { TvButton } from "@/tv/ui/tv-button";
import { TvShelf } from "@/tv/ui/tv-shelf";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

type TvDetailsSection = "episodes" | "cast" | "similar";
type DetailsScreen = ReturnType<typeof useDetailsScreen>;
type DetailsData = NonNullable<DetailsScreen["details"]["data"]>;

const SECTION_PADDING_TOP = 32;
const HERO_HEIGHT_RATIO = 0.68;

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

function heroModel(data: DetailsData, serverUrl: DetailsScreen["serverUrl"]) {
	const { metadata } = data;
	const backdrop = metadata.images.find((image) => image.data !== null && image.imageType === "backdrop");
	const backdropUrl =
		backdrop?.data !== undefined && backdrop.data !== null ? resolveImageUrl(serverUrl, backdrop.data.id, { width: 1920 }) : undefined;
	const posterUrl = pickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: 600 });
	const firstDuration = data.mediaFiles.at(0)?.duration ?? null;
	const durationMinutes = firstDuration !== null && firstDuration >= 60 ? Math.round(firstDuration / 60) : null;
	const playTarget = resolvePlayTarget(data);
	const typeOrRuntime = metadata.type === "tv_show" ? t().metaSeries() : formatRuntime(durationMinutes);
	return {
		backdropUrl: backdropUrl ?? posterUrl,
		metaParts: [metadata.releaseDate.slice(0, 4), typeOrRuntime, genreSummary(metadata.genres)].filter((part) => part.length > 0),
		ratingLabel: metadata.rating.avgScore > 0 ? metadata.rating.avgScore.toFixed(1) : undefined,
		playTargetId: playTarget.mediaFileId,
		playDisabled: playTarget.mediaFileId === undefined,
		resumeFileId: playTarget.resumeFileId,
	};
}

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

function TvDetailsBody({ screen, data }: { screen: DetailsScreen; data: DetailsData }): ReactNode {
	const { router, metadataId, serverUrl, similar, toggleWatchlist, ratingMutation, selectedSeasonIndex, setSelectedSeasonIndex } = screen;
	const { height: windowHeight } = useWindowDimensions();
	const { scrollRef, recordSectionTop, focusSection } = useSectionScroll();
	const { metadata, userState } = data;
	const hero = heroModel(data, serverUrl);
	const similarItems = (similar.data?.data ?? []).map((item) => toCardItem(serverUrl, item));
	const sectionKeys = useMemo<readonly TvDetailsSection[]>(
		() => (metadata.type === "tv_show" ? ["episodes", "cast", "similar"] : ["cast", "similar"]),
		[metadata.type],
	);
	const onOpenEpisode = useCallback((mediaFileId: string) => router.push(`/player/${mediaFileId}`), [router]);
	const onOpenPerson = useCallback((personId: string) => router.push(`/person/${personId}`), [router]);
	const onFocusEpisodes = useCallback(() => focusSection("episodes"), [focusSection]);
	const onFocusCast = useCallback(() => focusSection("cast"), [focusSection]);
	const onFocusSimilar = useCallback(() => focusSection("similar"), [focusSection]);

	const renderSection = (section: TvDetailsSection): ReactNode => {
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
			return (
				<TvCastShelf cast={castMembers(metadata.cast)} serverUrl={serverUrl} onOpenPerson={onOpenPerson} onFocusSection={onFocusCast} />
			);
		}
		return (
			<TvShelf
				title={t().detailsSimilar()}
				items={similarItems}
				onSelect={(card) => router.push(`/details/${card.id}`)}
				onFocusItem={onFocusSimilar}
			/>
		);
	};

	return (
		<View style={styles.root}>
			<FlatList
				ref={scrollRef}
				data={sectionKeys}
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
						backdropUrl={hero.backdropUrl}
						title={metadata.title}
						rating={hero.ratingLabel}
						metaParts={hero.metaParts}
						overview={metadata.overview ?? t().detailsNoDescription()}
					>
						<TvDetailsActions
							metadataId={metadataId}
							watchableFileIds={watchableFileIds(data)}
							resumeAvailable={hero.resumeFileId !== undefined}
							playDisabled={hero.playDisabled}
							progressPercent={hero.resumeFileId !== undefined ? resumePercent(userState.progress, hero.resumeFileId) : 0}
							onPlay={() => {
								if (hero.playTargetId !== undefined) router.push(`/player/${hero.playTargetId}`);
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
				renderItem={({ item }) => (
					<View style={styles.section} onLayout={(event) => recordSectionTop(item, event.nativeEvent.layout.y)}>
						{renderSection(item)}
					</View>
				)}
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
