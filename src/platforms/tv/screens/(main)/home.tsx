import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type FlatList, type LayoutChangeEvent, type ListRenderItem, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { prefetchDetails, useContinueWatching, useDiscover, usePopular, useServerUrl } from "@/common/features/browse/hooks";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import { openRandomPick, playMetadata } from "@/common/features/home/home-model";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvHomeBrowseRow } from "@/platforms/tv/screens/home/tv-home-browse-row";
import { TvHomeBackdrop, TvHomeHeroHeader } from "@/platforms/tv/screens/home/tv-home-hero";
import { useTvHomeHeroStore } from "@/platforms/tv/screens/home/tv-home-hero-store";
import {
	buildHomeShelves,
	type HomeHeroItem,
	type HomeShelf,
	pickInitialHero,
	resolveEntryHero,
} from "@/platforms/tv/screens/home/tv-home-model";
import { shelfScrollOffset } from "@/platforms/tv/screens/home/tv-home-scroll";
import { TvHomeMessage, TvHomeSkeleton } from "@/platforms/tv/screens/home/tv-home-states";
import { TvUpdateNotice } from "@/platforms/tv/screens/home/tv-update-notice";
import { TvShelf } from "@/platforms/tv/ui/tv-shelf";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const HERO_HEIGHT_RATIO = 0.62;
const DIM_DISTANCE = 320;
const DIM_MAX_OPACITY = 0.93;
const HERO_FOCUS_DEBOUNCE_MS = 250;
const SHELF_ROW_GAP = tvMetrics.rowGap;
const MAX_SHELF_SCROLL_RETRIES = 5;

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

function shelfKeyExtractor(shelf: HomeShelf) {
	return shelf.key;
}

interface HomeShelfRowProps {
	shelf: HomeShelf;
	index: number;
	onFocusCard: (shelf: HomeShelf, index: number, card: MediaCardModel) => void;
	onSelectCard: (shelf: HomeShelf, card: MediaCardModel) => void;
	onMeasureShelf: (index: number, height: number) => void;
}

const HomeShelfRow = memo(function HomeShelfRow({ shelf, index, onFocusCard, onSelectCard, onMeasureShelf }: HomeShelfRowProps) {
	const handleFocusItem = useCallback((card: MediaCardModel) => onFocusCard(shelf, index, card), [index, onFocusCard, shelf]);
	const handleSelect = useCallback((card: MediaCardModel) => onSelectCard(shelf, card), [onSelectCard, shelf]);
	const handleLayout = useCallback(
		(event: LayoutChangeEvent) => onMeasureShelf(index, event.nativeEvent.layout.height),
		[index, onMeasureShelf],
	);

	return (
		<View style={styles.shelf} onLayout={handleLayout}>
			<TvShelf
				title={shelf.title}
				items={shelf.cards}
				shape={shelf.shape}
				paddingLeft={tvMetrics.contentX}
				onSelect={handleSelect}
				onFocusItem={handleFocusItem}
			/>
		</View>
	);
});

export default function TvHomeScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const serverUrl = useServerUrl();
	const discover = useDiscover();
	const continueWatching = useContinueWatching();
	const popular = usePopular();
	const [deferredReady, setDeferredReady] = useState(false);
	const [randomBusy, setRandomBusy] = useState(false);
	const { height: windowHeight } = useWindowDimensions();

	const heroHeight = Math.round(windowHeight * HERO_HEIGHT_RATIO);
	const heroSectionHeight = windowHeight;

	const continueItems = continueWatching.data?.data;
	// Popular and the below-fold discover rails sit below the fold; hold their shelves until after first paint so
	// they never delay the hero. The shared hooks take no `enabled`, so the gate lives at this screen.
	const popularItems = deferredReady ? popular.data?.data : undefined;
	const visibleDiscover = useMemo(
		() => (deferredReady ? discover.data : { ...discover.data, recentlyAddedShows: [], trending: [], top10: [] }),
		[deferredReady, discover.data],
	);
	const shelves = useMemo(
		() => buildHomeShelves(serverUrl, visibleDiscover, continueItems ?? [], popularItems ?? []),
		[serverUrl, visibleDiscover, continueItems, popularItems],
	);
	const seedHero = useMemo(() => pickInitialHero(shelves), [shelves]);
	const seedBackdropUrl = seedHero?.backdropUrl;

	// Warm the seed backdrop as soon as recommendations resolve, so it is cached when the loading gate clears.
	useEffect(() => {
		if (seedBackdropUrl !== undefined) detach(Image.prefetch(seedBackdropUrl, { cachePolicy: "memory-disk" }));
	}, [seedBackdropUrl]);
	const setFocusedHero = useTvHomeHeroStore((state) => state.setFocusedHero);
	const resetFocusedHero = useTvHomeHeroStore((state) => state.resetFocusedHero);

	const listRef = useRef<FlatList<HomeShelf>>(null);
	const scrollY = useSharedValue(0);
	const scrollHandler = useAnimatedScrollHandler((event) => {
		scrollY.value = event.contentOffset.y;
	});
	const dimStyle = useAnimatedStyle(() => ({
		opacity: interpolate(scrollY.value, [0, DIM_DISTANCE], [0, DIM_MAX_OPACITY], "clamp"),
	}));
	const scrolledToRef = useRef<number | null>(null);
	const shelfHeightsRef = useRef<Map<number, number>>(new Map());
	const scrollRetryRef = useRef<{ index: number; attempts: number } | null>(null);
	// The index a scheduled animation frame may still retry. Kept apart from the attempt
	// counter: measuring the target shelf is the signal to retry, not a reason to cancel it.
	const pendingRetryIndexRef = useRef<number | null>(null);
	const heroTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	// New shelves may put the previously scrolled-to index elsewhere; let the next focus scroll again.
	// Measured heights belong to the previous list, so they must not offset the new one.
	const prevShelvesRef = useRef(shelves);
	useEffect(() => {
		if (prevShelvesRef.current === shelves) return;
		prevShelvesRef.current = shelves;
		scrolledToRef.current = null;
		scrollRetryRef.current = null;
		pendingRetryIndexRef.current = null;
		shelfHeightsRef.current.clear();
	}, [shelves]);

	const measureShelf = useCallback((index: number, height: number) => {
		shelfHeightsRef.current.set(index, height);
	}, []);

	useEffect(() => {
		return () => {
			if (heroTimerRef.current !== null) clearTimeout(heroTimerRef.current);
			resetFocusedHero();
		};
	}, [resetFocusedHero]);

	// The frame after mount is the first paint; the below-fold shelves join in on the render after it.
	useEffect(() => {
		const frame = requestAnimationFrame(() => {
			setDeferredReady(true);
		});
		return () => cancelAnimationFrame(frame);
	}, []);

	const scheduleHero = useCallback(
		(next: HomeHeroItem) => {
			if (heroTimerRef.current !== null) clearTimeout(heroTimerRef.current);
			heroTimerRef.current = setTimeout(() => {
				heroTimerRef.current = null;
				setFocusedHero(next);
				detach(prefetchDetails(next.metadataId));
			}, HERO_FOCUS_DEBOUNCE_MS);
		},
		[setFocusedHero],
	);

	const scrollToShelf = useCallback((index: number) => {
		if (scrolledToRef.current === index) return;
		scrolledToRef.current = index;
		scrollRetryRef.current = null;
		pendingRetryIndexRef.current = null;
		listRef.current?.scrollToIndex({ index, viewPosition: 1, viewOffset: -tvMetrics.safeBottom, animated: true });
	}, []);

	const scrollToTop = useCallback(() => {
		if (scrolledToRef.current === -1) return;
		scrolledToRef.current = -1;
		listRef.current?.scrollToOffset({ offset: 0, animated: true });
	}, []);

	// The tiles are the list footer: Android scrolls them only just into view, so finish the move.
	const scrollToBottom = useCallback(() => {
		scrolledToRef.current = null;
		listRef.current?.scrollToEnd({ animated: true });
	}, []);

	const focusCard = useCallback(
		(shelf: HomeShelf, index: number, card: MediaCardModel) => {
			const entry = shelf.entries.find((candidate) => candidate.card.id === card.id);
			if (entry === undefined) return;
			scheduleHero(resolveEntryHero(entry));
			scrollToShelf(index);
		},
		[scheduleHero, scrollToShelf],
	);

	const openCard = useCallback(
		(shelf: HomeShelf, card: MediaCardModel) => {
			const entry = shelf.entries.find((candidate) => candidate.card.id === card.id);
			if (entry === undefined) return;
			const hero = resolveEntryHero(entry);
			if (hero.playMediaFileId !== undefined) router.push(`/player/${hero.playMediaFileId}`);
			else router.push(`/details/${hero.metadataId}`);
		},
		[router],
	);

	// openRandomPick never rejects (it stays on home on failure), so the busy flag simply clears after it settles.
	const runRandomPick = useCallback(async (): Promise<void> => {
		if (randomBusy) return;
		setRandomBusy(true);
		await openRandomPick(router);
		setRandomBusy(false);
	}, [randomBusy, router]);

	const playFocusedHero = useCallback(
		(target: HomeHeroItem) => {
			detach(playMetadata(router, target.metadataId, target.playMediaFileId));
		},
		[router],
	);

	const openFocusedHeroDetails = useCallback(
		(target: HomeHeroItem) => {
			router.push(`/details/${target.metadataId}`);
		},
		[router],
	);

	const renderShelf = useCallback<ListRenderItem<HomeShelf>>(
		({ item, index }) => (
			<HomeShelfRow shelf={item} index={index} onFocusCard={focusCard} onSelectCard={openCard} onMeasureShelf={measureShelf} />
		),
		[focusCard, measureShelf, openCard],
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
			<TvHomeBackdrop seed={seedHero} />
			<TvUpdateNotice />
			<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />
			<Animated.FlatList
				removeClippedSubviews={false}
				ref={listRef}
				data={shelves}
				keyExtractor={shelfKeyExtractor}
				initialNumToRender={2}
				maxToRenderPerBatch={2}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				scrollEventThrottle={16}
				onScroll={scrollHandler}
				onScrollToIndexFailed={({ averageItemLength, index }) => {
					const retry = scrollRetryRef.current;
					const attempts = retry?.index === index ? retry.attempts : 0;
					if (attempts >= MAX_SHELF_SCROLL_RETRIES) return;
					scrollRetryRef.current = { index, attempts: attempts + 1 };
					const measuredHeights: Array<number | undefined> = [];
					for (let i = 0; i < index; i += 1) measuredHeights.push(shelfHeightsRef.current.get(i));
					const offset = shelfScrollOffset(index, measuredHeights, averageItemLength, heroSectionHeight, SHELF_ROW_GAP);
					listRef.current?.scrollToOffset({ offset, animated: true });
					// The offset scroll brings the target into the render window; retry once it has laid out.
					pendingRetryIndexRef.current = index;
					requestAnimationFrame(() => {
						if (pendingRetryIndexRef.current !== index) return;
						pendingRetryIndexRef.current = null;
						listRef.current?.scrollToIndex({ index, viewPosition: 1, viewOffset: -tvMetrics.safeBottom, animated: true });
					});
				}}
				showsVerticalScrollIndicator={false}
				style={styles.list}
				contentContainerStyle={styles.listContent}
				ListHeaderComponent={
					<TvHomeHeroHeader
						height={heroSectionHeight}
						seed={seedHero}
						onPlay={playFocusedHero}
						onDetails={openFocusedHeroDetails}
						onRandomPick={() => detach(runRandomPick())}
						randomBusy={randomBusy}
						onActionsFocus={scrollToTop}
					/>
				}
				ListFooterComponent={<TvHomeBrowseRow onFocus={scrollToBottom} />}
				renderItem={renderShelf}
			/>
		</View>
	);
}
