import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ScrollView, type ScrollViewInstance, useWindowDimensions, View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { useDetailsView, useServerUrl, useSimilar, useToggleWatchlist } from "@/features/browse/hooks";
import { castMembers, formatRuntime, watchableFileIds } from "@/features/details/details-logic";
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

const SECTION_PADDING_TOP = 32;

export default function TvDetailsScreen() {
	const router = useRouter();
	const { id } = useLocalSearchParams<{ id: string }>();
	const metadataId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const { height: windowHeight } = useWindowDimensions();
	const { data, isError, refetch } = useDetailsView(metadataId);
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
	const scrollRef = useRef<ScrollViewInstance>(null);
	const sectionTops = useRef<Partial<Record<TvDetailsSection, number>>>({});

	const recordSectionTop = useCallback((section: TvDetailsSection, top: number) => {
		sectionTops.current[section] = top;
	}, []);

	const focusSection = useCallback((section: TvDetailsSection) => {
		const top = sectionTops.current[section];
		if (top === undefined) return;
		scrollRef.current?.scrollTo({ y: Math.max(0, top - tvMetrics.safeTop), animated: true });
	}, []);

	if (data === undefined) {
		return (
			<View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: tvMetrics.gap, backgroundColor: tvColors.background }}>
				<TvText variant="heading">{isError ? t().errorGeneric() : t().loadingGeneric()}</TvText>
				{isError ? <TvButton label={t().retryButton()} primary onPress={() => detach(refetch())} /> : null}
			</View>
		);
	}

	const { metadata, userState, smartPlay } = data;
	const backdrop = metadata.images.find((image) => image.data !== null && image.imageType === "backdrop");
	const backdropUrl =
		backdrop?.data !== undefined && backdrop.data !== null ? resolveImageUrl(serverUrl, backdrop.data.id, { width: 1920 }) : undefined;
	const posterUrl = pickImageUrl(serverUrl, metadata.images, ["poster", "primary"], { width: 600 });
	const year = metadata.releaseDate.slice(0, 4);
	const firstDuration = data.mediaFiles.at(0)?.duration ?? null;
	const durationMinutes = firstDuration !== null && firstDuration >= 60 ? Math.round(firstDuration / 60) : null;
	const playableFile = data.mediaFiles.find((file) => file.isDefault) ?? data.mediaFiles.at(0);
	const playTargetId = smartPlay?.mediaFileId ?? playableFile?.id;
	const resumeAvailable = smartPlay !== null && smartPlay.type !== "new";
	const typeOrRuntime = metadata.type === "tv_show" ? t().metaSeries() : formatRuntime(durationMinutes);
	const metaParts = [year, typeOrRuntime, genreSummary(metadata.genres)].filter((part) => part.length > 0);
	const ratingLabel = metadata.rating.avgScore > 0 ? metadata.rating.avgScore.toFixed(1) : undefined;
	const cast = castMembers(metadata.cast);
	const similarItems = (similar.data?.data ?? []).map((item) => toCardItem(serverUrl, item));

	const play = (): void => {
		if (playTargetId !== undefined) router.push(`/player/${playTargetId}`);
	};

	return (
		<View style={{ flex: 1, backgroundColor: tvColors.background }}>
			<ScrollView
				ref={scrollRef}
				showsVerticalScrollIndicator={false}
				contentOffset={{ x: 0, y: 0 }}
				contentContainerStyle={{ paddingBottom: tvMetrics.safeBottom * 2 }}
			>
				<TvDetailsHero
					height={Math.round(windowHeight * 0.68)}
					backdropUrl={backdropUrl ?? posterUrl}
					title={metadata.title}
					rating={ratingLabel}
					metaParts={metaParts}
					overview={metadata.overview ?? t().detailsNoDescription()}
				>
					<TvDetailsActions
						metadataId={metadataId}
						watchableFileIds={watchableFileIds(data)}
						resumeAvailable={resumeAvailable}
						playDisabled={smartPlay === null && playableFile === undefined}
						progressPercent={resumeAvailable ? resumePercent(userState.progress, smartPlay.mediaFileId) : 0}
						onPlay={play}
						inWatchlist={userState.inWatchlist}
						watchlistPending={toggleWatchlist.isPending}
						onToggleWatchlist={() => toggleWatchlist.mutate(userState.inWatchlist)}
						rating={userState.rating}
						ratingPending={ratingMutation.isPending}
						onPickRating={(value) => ratingMutation.mutate({ rating: value, current: userState.rating })}
					/>
				</TvDetailsHero>
				{metadata.type === "tv_show" ? (
					<View style={{ paddingTop: SECTION_PADDING_TOP }} onLayout={(event) => recordSectionTop("episodes", event.nativeEvent.layout.y)}>
						<TvEpisodesShelf
							seasons={data.seasons}
							selectedSeasonIndex={selectedSeasonIndex}
							onSelectSeason={setSelectedSeasonIndex}
							progress={userState.progress}
							serverUrl={serverUrl}
							onOpenEpisode={(mediaFileId) => router.push(`/player/${mediaFileId}`)}
							onFocusSection={() => focusSection("episodes")}
						/>
					</View>
				) : null}
				<View style={{ paddingTop: SECTION_PADDING_TOP }} onLayout={(event) => recordSectionTop("cast", event.nativeEvent.layout.y)}>
					<TvCastShelf
						cast={cast}
						serverUrl={serverUrl}
						onOpenPerson={(personId) => router.push(`/person/${personId}`)}
						onFocusSection={() => focusSection("cast")}
					/>
				</View>
				<View style={{ paddingTop: SECTION_PADDING_TOP }} onLayout={(event) => recordSectionTop("similar", event.nativeEvent.layout.y)}>
					<TvShelf
						title={t().detailsSimilar()}
						items={similarItems}
						onSelect={(item) => router.push(`/details/${item.id}`)}
						onFocusItem={() => focusSection("similar")}
					/>
				</View>
			</ScrollView>
		</View>
	);
}
