import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { reelvault } from "@/client/runtime";
import type { MediaCardModel } from "@/components/browse/media-card";
import { useContinueWatching, useDiscover, usePopular, useServerUrl } from "@/features/browse/hooks";
import { resolvePlayTarget } from "@/features/details/details-logic";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvHomeBrowseRow } from "@/tv/home/tv-home-browse-row";
import { TvHomeBackdrop, TvHomeHero } from "@/tv/home/tv-home-hero";
import { buildHomeShelves, type HomeHeroItem, type HomeShelf, pickInitialHero } from "@/tv/home/tv-home-model";
import { TvHomeMessage, TvHomeSkeleton } from "@/tv/home/tv-home-states";
import { TvUpdateNotice } from "@/tv/home/tv-update-notice";
import { TvShelf } from "@/tv/ui/tv-shelf";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const HERO_HEIGHT_RATIO = 0.62;
const SHELF_PEEK = 150;
const DIM_DISTANCE = 320;
const DIM_MAX_OPACITY = 0.93;
const HERO_FOCUS_DEBOUNCE_MS = 250;
const SHELF_ROW_GAP = tvMetrics.rowGap;

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: tvColors.background,
	},
	dim: {
		backgroundColor: tvColors.background,
	},
	list: {
		flex: 1,
	},
	listContent: {
		paddingBottom: tvMetrics.safeBottom * 2,
	},
	shelf: {
		marginBottom: SHELF_ROW_GAP,
	},
});

export default function TvHomeScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const serverUrl = useServerUrl();
	const discover = useDiscover();
	const continueWatching = useContinueWatching();
	const popular = usePopular();
	const { height: windowHeight } = useWindowDimensions();

	const heroHeight = Math.round(windowHeight * HERO_HEIGHT_RATIO);
	const heroSectionHeight = Math.max(0, windowHeight - SHELF_PEEK);

	const continueItems = continueWatching.data?.data;
	const popularItems = popular.data?.data;
	const shelves = useMemo(
		() => buildHomeShelves(serverUrl, discover.data, continueItems ?? [], popularItems ?? []),
		[serverUrl, discover.data, continueItems, popularItems],
	);
	const seedHero = useMemo(() => pickInitialHero(shelves), [shelves]);
	const [focusedHero, setFocusedHero] = useState<HomeHeroItem | undefined>();
	const hero = focusedHero ?? seedHero;

	const listRef = useRef<FlatList<HomeShelf>>(null);
	const scrollY = useSharedValue(0);
	const scrollHandler = useAnimatedScrollHandler((event) => {
		scrollY.value = event.contentOffset.y;
	});
	const dimStyle = useAnimatedStyle(() => ({
		opacity: interpolate(scrollY.value, [0, DIM_DISTANCE], [0, DIM_MAX_OPACITY], "clamp"),
	}));
	const scrolledToRef = useRef<number | null>(null);
	const heroTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (heroTimerRef.current !== null) clearTimeout(heroTimerRef.current);
		};
	}, []);

	const scheduleHero = useCallback((next: HomeHeroItem) => {
		if (heroTimerRef.current !== null) clearTimeout(heroTimerRef.current);
		heroTimerRef.current = setTimeout(() => {
			heroTimerRef.current = null;
			setFocusedHero(next);
		}, HERO_FOCUS_DEBOUNCE_MS);
	}, []);

	const scrollToShelf = useCallback((index: number) => {
		if (scrolledToRef.current === index) return;
		scrolledToRef.current = index;
		listRef.current?.scrollToIndex({ index, viewPosition: 1, viewOffset: -tvMetrics.safeBottom, animated: true });
	}, []);

	const scrollToTop = useCallback(() => {
		if (scrolledToRef.current === -1) return;
		scrolledToRef.current = -1;
		listRef.current?.scrollToOffset({ offset: 0, animated: true });
	}, []);

	const focusCard = useCallback(
		(shelf: HomeShelf, index: number, card: MediaCardModel) => {
			const entry = shelf.entries.find((candidate) => candidate.card.id === card.id);
			if (entry === undefined) return;
			scheduleHero(entry.hero);
			scrollToShelf(index);
		},
		[scheduleHero, scrollToShelf],
	);

	const playHero = useCallback(
		async (target: HomeHeroItem) => {
			if (target.playMediaFileId !== undefined) {
				router.push(`/player/${target.playMediaFileId}`);
				return;
			}
			try {
				const view = await reelvault.metadata.getDetailsView(target.metadataId);
				const mediaFileId = resolvePlayTarget(view).mediaFileId;
				if (mediaFileId === undefined) router.push(`/details/${target.metadataId}`);
				else router.push(`/player/${mediaFileId}`);
			} catch {
				router.push(`/details/${target.metadataId}`);
			}
		},
		[router],
	);

	const openCard = useCallback(
		(shelf: HomeShelf, card: MediaCardModel) => {
			const entry = shelf.entries.find((candidate) => candidate.card.id === card.id);
			if (entry === undefined) return;
			if (entry.hero.playMediaFileId !== undefined) router.push(`/player/${entry.hero.playMediaFileId}`);
			else router.push(`/details/${entry.hero.metadataId}`);
		},
		[router],
	);

	const loading = discover.isLoading || continueWatching.isLoading;
	const failed = discover.isError;

	if (status !== "ready") return null;
	if (loading) return <TvHomeSkeleton heroHeight={heroHeight} />;
	if (failed) {
		return <TvHomeMessage text={t().errorGeneric()} actionLabel={t().retryButton()} onAction={() => detach(discover.refetch())} />;
	}
	if (shelves.length === 0) return <TvHomeMessage text={t().homeEmpty()} />;

	return (
		<View style={styles.root}>
			<TvHomeBackdrop item={hero} />
			<TvUpdateNotice />
			<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />
			<Animated.FlatList
				ref={listRef}
				data={shelves}
				keyExtractor={(shelf) => shelf.key}
				initialNumToRender={2}
				maxToRenderPerBatch={2}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				scrollEventThrottle={16}
				onScroll={scrollHandler}
				onScrollToIndexFailed={({ averageItemLength, index }) => {
					listRef.current?.scrollToOffset({ offset: averageItemLength * index + heroSectionHeight, animated: true });
				}}
				showsVerticalScrollIndicator={false}
				style={styles.list}
				contentContainerStyle={styles.listContent}
				ListHeaderComponent={
					<TvHomeHero
						item={hero}
						height={heroSectionHeight}
						onPlay={() => {
							if (hero !== undefined) detach(playHero(hero));
						}}
						onDetails={() => {
							if (hero !== undefined) router.push(`/details/${hero.metadataId}`);
						}}
						onActionsFocus={scrollToTop}
					/>
				}
				ListFooterComponent={<TvHomeBrowseRow />}
				renderItem={({ item, index }) => (
					<View style={styles.shelf}>
						<TvShelf
							title={item.title}
							items={item.cards}
							shape={item.shape}
							paddingLeft={tvMetrics.contentX}
							onSelect={(card) => openCard(item, card)}
							onFocusItem={(card) => focusCard(item, index, card)}
						/>
					</View>
				)}
			/>
		</View>
	);
}
