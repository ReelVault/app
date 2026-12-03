import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	Animated,
	type LayoutRectangle,
	ScrollView,
	type ScrollViewInstance,
	StyleSheet,
	useAnimatedValue,
	useWindowDimensions,
	View,
} from "react-native";
import { reelvault } from "@/client/runtime";
import type { MediaCardModel } from "@/components/browse/media-card";
import { useContinueWatching, useDiscover, usePopular, useServerUrl } from "@/features/browse/hooks";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvHomeBrowseRow } from "@/tv/home/tv-home-browse-row";
import { TvHomeBackdrop, TvHomeHero } from "@/tv/home/tv-home-hero";
import { buildHomeShelves, type HomeHeroItem, type HomeShelf, type HomeShelfKey, pickInitialHero } from "@/tv/home/tv-home-model";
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

	const scrollRef = useRef<ScrollViewInstance>(null);
	const scrollY = useAnimatedValue(0);
	const dimOpacity = scrollY.interpolate({ inputRange: [0, DIM_DISTANCE], outputRange: [0, DIM_MAX_OPACITY], extrapolate: "clamp" });
	const shelfLayouts = useRef(new Map<HomeShelfKey, LayoutRectangle>());
	const scrolledToRef = useRef<number | undefined>(undefined);
	const heroTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	useEffect(() => {
		return () => {
			if (heroTimerRef.current !== undefined) clearTimeout(heroTimerRef.current);
		};
	}, []);

	const scheduleHero = useCallback((next: HomeHeroItem) => {
		if (heroTimerRef.current !== undefined) clearTimeout(heroTimerRef.current);
		heroTimerRef.current = setTimeout(() => {
			heroTimerRef.current = undefined;
			setFocusedHero(next);
		}, HERO_FOCUS_DEBOUNCE_MS);
	}, []);

	const scrollTo = useCallback((offset: number) => {
		if (scrolledToRef.current === offset) return;
		scrolledToRef.current = offset;
		scrollRef.current?.scrollTo({ y: offset, animated: true });
	}, []);

	const scrollToShelf = useCallback(
		(key: HomeShelfKey) => {
			const layout = shelfLayouts.current.get(key);
			if (layout === undefined) return;
			scrollTo(Math.max(0, layout.y - (windowHeight - layout.height - tvMetrics.safeBottom)));
		},
		[scrollTo, windowHeight],
	);

	const registerShelf = useCallback((key: HomeShelfKey, layout: LayoutRectangle) => {
		shelfLayouts.current.set(key, layout);
	}, []);

	const focusCard = useCallback(
		(shelf: HomeShelf, card: MediaCardModel) => {
			const entry = shelf.entries.find((candidate) => candidate.card.id === card.id);
			if (entry === undefined) return;
			scheduleHero(entry.hero);
			scrollToShelf(shelf.key);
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
				const defaultFile = view.mediaFiles.find((file) => file.isDefault) ?? view.mediaFiles.at(0);
				const mediaFileId = view.smartPlay?.mediaFileId ?? defaultFile?.id;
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

	const scrollToTop = useCallback(() => {
		scrollTo(0);
	}, [scrollTo]);

	const loading = discover.isLoading || continueWatching.isLoading;
	const failed = discover.isError;

	if (status !== "ready") return null;
	if (loading) return <TvHomeSkeleton heroHeight={heroHeight} />;
	if (failed) {
		return <TvHomeMessage text={t().errorGeneric()} actionLabel={t().retryButton()} onAction={() => detach(discover.refetch())} />;
	}
	if (shelves.length === 0) return <TvHomeMessage text={t().homeEmpty()} />;

	return (
		<View style={{ flex: 1, backgroundColor: tvColors.background }}>
			<TvHomeBackdrop item={hero} />
			<TvUpdateNotice />
			<Animated.View
				pointerEvents="none"
				style={[StyleSheet.absoluteFill, { backgroundColor: tvColors.background, opacity: dimOpacity }]}
			/>
			<ScrollView
				ref={scrollRef}
				scrollEventThrottle={16}
				onScroll={(event) => scrollY.setValue(event.nativeEvent.contentOffset.y)}
				showsVerticalScrollIndicator={false}
				style={{ flex: 1 }}
				contentContainerStyle={{ paddingBottom: tvMetrics.safeBottom * 2 }}
			>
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
				{shelves.map((shelf) => (
					<View
						key={shelf.key}
						onLayout={(event) => registerShelf(shelf.key, event.nativeEvent.layout)}
						style={{ marginBottom: SHELF_ROW_GAP }}
					>
						<TvShelf
							title={shelf.title}
							items={shelf.cards}
							shape={shelf.shape}
							paddingLeft={tvMetrics.contentX}
							onSelect={(card) => openCard(shelf, card)}
							onFocusItem={(card) => focusCard(shelf, card)}
						/>
					</View>
				))}
				<TvHomeBrowseRow />
			</ScrollView>
		</View>
	);
}
