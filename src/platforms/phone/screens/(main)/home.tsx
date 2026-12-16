import type { Announcement, ContinueWatchingItem } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useQueryClient } from "@tanstack/react-query";
import { BlurTargetView } from "expo-blur";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { openURL } from "expo-linking";
import { useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Clock from "lucide-react-native/icons/clock";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Info from "lucide-react-native/icons/info";
import Play from "lucide-react-native/icons/play";
import Popcorn from "lucide-react-native/icons/popcorn";
import Shuffle from "lucide-react-native/icons/shuffle";
import Star from "lucide-react-native/icons/star";
import X from "lucide-react-native/icons/x";
import { type ComponentRef, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { continueWatchingOperationKey } from "@/common/api/mutation-outbox";
import { reelvault } from "@/common/api/runtime";
import { useAppMutation } from "@/common/api/use-app-mutation";
import { useAnnouncement } from "@/common/features/announcement/use-announcement";
import { useContinueWatching, useDiscover, usePopular, useServerUrl } from "@/common/features/browse/hooks";
import { invalidateContinueWatchingActionCaches } from "@/common/features/details/watched-state-invalidations";
import {
	anyHomeShelfFailed,
	continueWatchingEpisodeLabel,
	continueWatchingHeroMeta,
	homeShelfDescriptors,
	metadataHeroMeta,
	openRandomPick,
	playMetadata,
} from "@/common/features/home/home-model";
import { useSessionStore } from "@/common/features/session/session-store";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { withAlpha } from "@/common/lib/color";
import { detach } from "@/common/lib/detach";
import { fontFamily } from "@/common/lib/fonts";
import { formatDecimalForLocale } from "@/common/lib/format";
import { resolveImageUrl, toCardItem } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { MediaRow } from "@/platforms/phone/ui/browse/media-row";
import { useHeroRotation } from "@/platforms/phone/ui/browse/use-hero-rotation";
import { Chip } from "@/platforms/phone/ui/chip";
import { Dialog } from "@/platforms/phone/ui/dialog";
import { PagerDots } from "@/platforms/phone/ui/pager-dots";
import { ProgressBar } from "@/platforms/phone/ui/progress-bar";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { ScreenHeader } from "@/platforms/phone/ui/screen-header";
import { SkeletonHero, SkeletonRail } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

const HERO_SLIDES_MAX = 5;
const CW_CARD_WIDTH = 210;
const HTTP_URL_REGEX = /^https?:\/\//i;
const TRAILING_SLASH_REGEX = /\/+$/;

type CwActionKind = "watched" | "reset" | "dismiss";

type CwActionRunner = (item: ContinueWatchingItem) => Promise<unknown>;

const cwActions: Record<CwActionKind, CwActionRunner> = {
	watched: (item) => reelvault.me.bulkCreateWatchedHistory([item.mediaFileId]),
	reset: (item) => reelvault.me.resetPlaybackProgress(item.mediaFileId),
	dismiss: (item) => reelvault.me.updateContinueWatchingState(item.metadata.id, { dismissed: true }),
};

interface HeroSlide {
	key: string;
	metadataId: string;
	title: string;
	releaseDate: string | undefined;
	seasonsLabel: string | undefined;
	rating: number | undefined;
	backdropUrl: string | undefined;
}

const styles = StyleSheet.create({
	chipScroll: {
		flex: 1,
	},
	chipRow: {
		...rowStyle({ gap: "sm", align: "center" }),
	},
	blurTarget: {
		flex: 1,
	},
	root: {
		flex: 1,
	},
	announcement: {
		...rowStyle({ gap: "sm", align: "flex-start" }),
		marginHorizontal: layout.screenX,
		marginBottom: spacing.sm,
		padding: spacing.md,
		borderWidth: layout.hairline,
		borderRadius: radius.md,
	},
	announcementBody: {
		flex: 1,
		gap: spacing.xs,
	},
	announcementTitle: {
		fontSize: typography.body,
		fontFamily: fontFamily.heading,
	},
	announcementClose: {
		padding: spacing.xs,
	},
	hero: {
		width: "100%",
	},
	heroTop: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		height: 240,
	},
	heroFade: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: "60%",
	},
	headerOverlay: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		paddingHorizontal: layout.screenX,
		zIndex: 2,
	},
	sectionHeader: {
		paddingHorizontal: layout.screenX,
	},
	heroBottom: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		paddingBottom: layout.tabBarHeight + spacing.xl,
		paddingHorizontal: layout.screenX,
	},
	heroKicker: {
		textAlign: "center",
	},
	heroTitle: {
		fontSize: typography.hero,
		fontFamily: fontFamily.display,
		textAlign: "center",
		color: overlay.white,
	},
	metaRow: {
		...rowStyle({ gap: "md", align: "center", justify: "center" }),
	},
	heroActions: {
		position: "absolute",
		left: layout.screenX,
		right: layout.screenX,
		bottom: spacing.lg,
	},
	heroActionFlex: {
		flex: 1,
	},
	section: {
		gap: spacing.lg,
		paddingTop: spacing.xxl,
	},
	cwCard: {
		width: CW_CARD_WIDTH,
		gap: spacing.xs,
	},
	cwBackdrop: {
		width: "100%",
		aspectRatio: 16 / 9,
		borderRadius: radius.md,
		overflow: "hidden",
		justifyContent: "center",
		alignItems: "center",
	},
	playCircle: {
		width: layout.touchTarget,
		height: layout.touchTarget,
		borderRadius: radius.full,
		backgroundColor: overlay.soft,
		alignItems: "center",
		justifyContent: "center",
	},
	playTriangle: {
		width: 0,
		height: 0,
		borderTopWidth: 8,
		borderBottomWidth: 8,
		borderLeftWidth: 13,
		borderTopColor: "transparent",
		borderBottomColor: "transparent",
		borderLeftColor: overlay.white,
		marginLeft: spacing.xs,
	},
	cwProgress: {
		marginTop: spacing.xs,
	},
	railContent: {
		paddingHorizontal: layout.screenX,
	},
	railGap: {
		width: spacing.md,
	},
	staleError: {
		marginHorizontal: layout.screenX,
		paddingTop: spacing.lg,
	},
});

function resolveAnnouncementUrl(link: string | undefined, serverUrl: string | undefined): string | undefined {
	if (link === undefined || link.length === 0) return undefined;
	if (HTTP_URL_REGEX.test(link)) return link;
	if (link.startsWith("/") && serverUrl !== undefined && serverUrl.length > 0) {
		return `${serverUrl.replace(TRAILING_SLASH_REGEX, "")}${link}`;
	}
	return undefined;
}

function AnnouncementBanner({
	announcement,
	serverUrl,
	onDismiss,
}: {
	announcement: Announcement;
	serverUrl: string | undefined;
	onDismiss: () => void;
}): ReactNode {
	const { colors } = useTheme();
	const palette = {
		info: { border: colors.border, background: colors.surfaceElevated, title: colors.accent },
		warning: { border: colors.warning, background: `${colors.warning}1A`, title: colors.warning },
		critical: { border: colors.danger, background: `${colors.danger}1A`, title: colors.danger },
	}[announcement.level];
	const url = resolveAnnouncementUrl(announcement.link, serverUrl);
	const openLink = useCallback(async () => {
		if (url === undefined) return;
		try {
			await openURL(url);
		} catch {
			showToast(t().errorGeneric(), "error");
		}
	}, [url]);

	return (
		<View style={[styles.announcement, { borderColor: palette.border, backgroundColor: palette.background }]}>
			<AppPressable
				style={styles.announcementBody}
				onPress={openLink}
				disabled={url === undefined}
				accessibilityRole={url === undefined ? undefined : "link"}
			>
				<AppText style={styles.announcementTitle} color={palette.title}>
					{announcement.title}
				</AppText>
				<AppText variant="label" color={colors.textMuted}>
					{announcement.message}
				</AppText>
			</AppPressable>
			<AppPressable
				accessibilityRole="button"
				accessibilityLabel={t().announcementDismiss()}
				hitSlop={8}
				style={styles.announcementClose}
				onPress={onDismiss}
			>
				<X size={iconSize.sm} color={colors.textMuted} />
			</AppPressable>
		</View>
	);
}

function buildHeroSlides(
	serverUrl: string | undefined,
	discover: ReturnType<typeof useDiscover>["data"] | undefined,
	cwItems: readonly ContinueWatchingItem[],
): HeroSlide[] {
	const recommendations = discover?.recommendations ?? [];
	const recSlides: HeroSlide[] = recommendations.slice(0, HERO_SLIDES_MAX).map((item) => {
		const meta = metadataHeroMeta(serverUrl, item, {
			eyebrow: t().homeRecommendedFor(),
			backdropWidth: 1000,
			backdropFallback: "anyImage",
			yearMode: "slice",
		});
		return {
			key: `rec-${item.id}`,
			metadataId: item.id,
			title: item.title,
			releaseDate: meta.year,
			seasonsLabel: meta.typeLabel,
			rating: meta.rating,
			backdropUrl: meta.backdropUrl,
		};
	});
	if (recSlides.length > 0) return recSlides;
	return cwItems.slice(0, HERO_SLIDES_MAX).map((item) => {
		const meta = continueWatchingHeroMeta(serverUrl, item, {
			eyebrow: t().homeRecommendedFor(),
			backdropWidth: 1000,
			includeEpisodeTitle: true,
			fallbackToTypeLabel: false,
			backdropCacheKey: false,
		});
		return {
			key: `cw-${item.mediaFileId}`,
			metadataId: item.metadata.id,
			title: item.metadata.title,
			releaseDate: undefined,
			seasonsLabel: meta.typeLabel,
			rating: undefined,
			backdropUrl: meta.backdropUrl,
		};
	});
}

function ContinueCard({
	item,
	serverUrl,
	onPress,
	onLongPress,
}: {
	item: ContinueWatchingItem;
	serverUrl: string | undefined;
	onPress: () => void;
	onLongPress: () => void;
}): ReactNode {
	const { colors } = useTheme();
	const episodeLabel = continueWatchingEpisodeLabel(item, { includeEpisodeTitle: true });
	return (
		<AppPressable style={styles.cwCard} onPress={onPress} onLongPress={onLongPress}>
			<View style={[styles.cwBackdrop, { backgroundColor: colors.surfaceElevated }]}>
				{item.backdropId !== null ? (
					<Image
						source={{
							uri: resolveImageUrl(serverUrl, item.backdropId, { width: 500, cacheKey: item.backdropUpdatedAt ?? undefined }),
						}}
						style={StyleSheet.absoluteFill}
						contentFit="cover"
						recyclingKey={item.mediaFileId}
						cachePolicy="memory-disk"
					/>
				) : null}
				<View style={styles.playCircle}>
					<View style={styles.playTriangle} />
				</View>
			</View>
			<View style={styles.cwProgress}>
				<ProgressBar percent={item.progressPercent} height={layout.progressHeight} />
			</View>
			<AppText variant="body" numberOfLines={1}>
				{item.metadata.title}
			</AppText>
			{episodeLabel !== undefined ? (
				<AppText numberOfLines={1} variant="label" color={colors.textMuted}>
					{episodeLabel}
				</AppText>
			) : null}
		</AppPressable>
	);
}

function CwGap(): ReactNode {
	return <View style={styles.railGap} />;
}

function CwRail({
	items,
	serverUrl,
	onPlay,
	onLongPress,
}: {
	items: readonly ContinueWatchingItem[];
	serverUrl: string | undefined;
	onPlay: (item: ContinueWatchingItem) => void;
	onLongPress: (item: ContinueWatchingItem) => void;
}): ReactNode {
	return (
		<FlashList
			horizontal
			data={items}
			renderItem={({ item }) => (
				<ContinueCard item={item} serverUrl={serverUrl} onPress={() => onPlay(item)} onLongPress={() => onLongPress(item)} />
			)}
			keyExtractor={(item) => item.mediaFileId}
			ItemSeparatorComponent={CwGap}
			contentContainerStyle={styles.railContent}
			showsHorizontalScrollIndicator={false}
		/>
	);
}

function CwActionsDialog({
	item,
	busy,
	onPick,
	onClose,
}: {
	item: ContinueWatchingItem;
	busy: boolean;
	onPick: (kind: CwActionKind) => void;
	onClose: () => void;
}): ReactNode {
	return (
		<Dialog onClose={onClose}>
			<AppText variant="heading" numberOfLines={1}>
				{item.metadata.title}
			</AppText>
			<AppButton label={t().cwMarkWatched()} variant="ghost" disabled={busy} onPress={() => onPick("watched")} />
			<AppButton label={t().cwResetProgress()} variant="ghost" disabled={busy} onPress={() => onPick("reset")} />
			<AppButton label={t().cwDismiss()} variant="ghost" disabled={busy} onPress={() => onPick("dismiss")} />
			<AppButton label={t().confirmCancel()} variant="ghost" onPress={onClose} />
		</Dialog>
	);
}

function HomeHero({
	slides,
	onOpenDetails,
	onPlay,
}: {
	slides: HeroSlide[];
	onOpenDetails: (metadataId: string) => void;
	onPlay: (metadataId: string) => void;
}): ReactNode {
	const { colors } = useTheme();
	const { height: windowHeight, width: windowWidth } = useWindowDimensions();
	const heroHeight = windowHeight * 0.6;
	const heroScrollRef = useRef<FlatList<HeroSlide>>(null);
	const { activeIndex, onDotPress, onMomentumScrollEnd, onScrollBeginDrag } = useHeroRotation<HeroSlide>({
		count: slides.length,
		pageWidth: windowWidth,
		listRef: heroScrollRef,
	});

	return (
		<>
			<FlatList
				ref={heroScrollRef}
				horizontal
				pagingEnabled
				showsHorizontalScrollIndicator={false}
				style={{ height: heroHeight }}
				data={slides}
				keyExtractor={(slide) => slide.key}
				getItemLayout={(_data, index) => ({ length: windowWidth, offset: windowWidth * index, index })}
				windowSize={3}
				initialNumToRender={1}
				maxToRenderPerBatch={1}
				removeClippedSubviews
				onScrollBeginDrag={onScrollBeginDrag}
				onMomentumScrollEnd={onMomentumScrollEnd}
				renderItem={({ item: slide }) => (
					<AppPressable style={[styles.hero, { width: windowWidth, height: heroHeight }]} onPress={() => onOpenDetails(slide.metadataId)}>
						{slide.backdropUrl !== undefined ? (
							<Image
								source={{ uri: slide.backdropUrl }}
								style={StyleSheet.absoluteFill}
								contentFit="cover"
								transition={250}
								recyclingKey={slide.key}
								cachePolicy="memory-disk"
								priority="high"
							/>
						) : null}
						<LinearGradient
							colors={[withAlpha(colors.background, 0.95), withAlpha(colors.background, 0.7), "transparent"]}
							style={styles.heroTop}
						/>
						<LinearGradient colors={["transparent", withAlpha(colors.background, 0.7), colors.background]} style={styles.heroFade} />
						<Stack gap="sm" style={styles.heroBottom}>
							<AppText variant="label" color={colors.accent} style={styles.heroKicker}>
								{t().homeRecommendedFor()}
							</AppText>
							<AppText style={styles.heroTitle} numberOfLines={2}>
								{slide.title}
							</AppText>
							<View style={styles.metaRow}>
								{slide.rating !== undefined ? (
									<Row gap="sm" align="center">
										<Star size={iconSize.xs} color={colors.warning} />
										<AppText variant="label" color={colors.textMuted}>
											{formatDecimalForLocale(slide.rating, currentMessageLocale())}
										</AppText>
									</Row>
								) : null}
								{slide.releaseDate !== undefined ? (
									<AppText variant="label" color={colors.textMuted}>
										{slide.releaseDate}
									</AppText>
								) : null}
								{slide.seasonsLabel !== undefined ? (
									<Row gap="sm" align="center">
										<Clock size={iconSize.xs} color={colors.textMuted} />
										<AppText variant="label" color={colors.textMuted}>
											{slide.seasonsLabel}
										</AppText>
									</Row>
								) : null}
							</View>
						</Stack>
						<Row gap="sm" style={styles.heroActions}>
							<AppButton
								label={t().heroPlay()}
								icon={<Play size={iconSize.md} color={colors.accent} fill={colors.accent} />}
								onPress={() => onPlay(slide.metadataId)}
								style={styles.heroActionFlex}
							/>
							<AppButton
								label={t().detailsButton()}
								variant="tonal"
								icon={<Info size={iconSize.md} color={colors.textPrimary} />}
								onPress={() => onOpenDetails(slide.metadataId)}
								style={styles.heroActionFlex}
							/>
						</Row>
					</AppPressable>
				)}
			/>
			<PagerDots
				count={slides.length}
				activeIndex={activeIndex}
				labelFor={(index) => `${t().homeHeaderTitle()} ${index + 1}`}
				onPress={onDotPress}
			/>
		</>
	);
}

interface HomeRailsProps {
	cwItems: ContinueWatchingItem[];
	discover: ReturnType<typeof useDiscover>;
	popular: ReturnType<typeof usePopular>;
	serverUrl: string | undefined;
	onPlay: (mediaFileId: string) => void;
	onOpenDetails: (metadataId: string) => void;
	onCwLongPress: (item: ContinueWatchingItem) => void;
}

function HomeRails({ cwItems, discover, popular, serverUrl, onPlay, onOpenDetails, onCwLongPress }: HomeRailsProps): ReactNode {
	return useMemo((): ReactNode => {
		const descriptors = homeShelfDescriptors(
			{
				continueItems: cwItems,
				recentlyAddedMovies: discover.data.recentlyAddedMovies,
				recentlyAddedShows: discover.data.recentlyAddedShows,
				recommendations: discover.data.recommendations,
				popularItems: popular.data?.data ?? [],
				trendingItems: discover.data.trending,
				top10Items: discover.data.top10.map((item) => ({ rank: item.rank, metadata: item.metadata })),
			},
			{
				order: ["continue", "popular", "recommended", "trending", "top10", "recentMovies", "recentShows"],
				recommendationsOffset: HERO_SLIDES_MAX,
			},
		);
		return (
			<>
				{descriptors.map((descriptor) => {
					if (descriptor.key === "continue") {
						return (
							<View key={descriptor.key} style={styles.section}>
								<AppText variant="heading" style={styles.sectionHeader}>
									{descriptor.title}
								</AppText>
								<CwRail
									items={descriptor.items}
									serverUrl={serverUrl}
									onPlay={(item) => onPlay(item.mediaFileId)}
									onLongPress={onCwLongPress}
								/>
							</View>
						);
					}
					if (descriptor.key === "top10") {
						return (
							<View key={descriptor.key} style={styles.section}>
								<MediaRow
									title={descriptor.title}
									items={descriptor.items.map((item) => ({ ...toCardItem(serverUrl, item.metadata), rank: item.rank }))}
									onPressItem={onOpenDetails}
								/>
							</View>
						);
					}
					return (
						<View key={descriptor.key} style={styles.section}>
							<MediaRow
								title={descriptor.title}
								items={descriptor.items.map((item) => toCardItem(serverUrl, item))}
								onPressItem={onOpenDetails}
							/>
						</View>
					);
				})}
			</>
		);
	}, [cwItems, discover.data, popular.data, serverUrl, onPlay, onOpenDetails, onCwLongPress]);
}

export default function HomeScreen() {
	const router = useRouter();
	const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
	const queryClient = useQueryClient();
	const { colors } = useTheme();
	const status = useSessionStore((state) => state.status);
	const serverUrl = useServerUrl();
	const discover = useDiscover();
	const continueWatching = useContinueWatching();
	const popular = usePopular();
	const announcementState = useAnnouncement();
	const [cwMenuItem, setCwMenuItem] = useState<ContinueWatchingItem | null>(null);
	const [railsReady, setRailsReady] = useState(false);
	const randomBusyRef = useRef(false);
	const [headerHeight, setHeaderHeight] = useState(0);

	// The frame after mount is the first paint; the rails join in on the render after it, like the TV home.
	useEffect(() => {
		const frame = requestAnimationFrame(() => {
			setRailsReady(true);
		});
		return () => cancelAnimationFrame(frame);
	}, []);

	const cwItems = useMemo(() => continueWatching.data?.data ?? [], [continueWatching.data]);
	const anyShelfFailed = anyHomeShelfFailed([discover.anyShelfFailed, continueWatching.isError, popular.isError]);
	const slides = useMemo(() => buildHeroSlides(serverUrl, discover.data, cwItems), [serverUrl, discover.data, cwItems]);
	const recommendations = discover.data.recommendations;
	const loading = discover.isLoading || (recommendations.length === 0 && continueWatching.isLoading);
	const failed = discover.isError && slides.length === 0 && cwItems.length === 0;
	const empty = !discover.isLoading && slides.length === 0 && (recommendations.length > 0 || !continueWatching.isLoading);

	const cwMutation = useAppMutation({
		mutationFn: ({ item, kind }: { item: ContinueWatchingItem; kind: CwActionKind }) => cwActions[kind](item),
		outbox: ({ item, kind }) => ({
			key: continueWatchingOperationKey(kind, item.metadata.id),
			kind: "continue-watching",
			payload: { action: kind, metadataId: item.metadata.id, mediaFileId: item.mediaFileId },
		}),
		onSuccess: (_result, { item, kind }) => {
			setCwMenuItem(null);
			detach(invalidateContinueWatchingActionCaches(queryClient, item.metadata.id, kind));
		},
	});

	// openRandomPick never rejects (it stays on home and toasts on failure), so the guard simply reopens after it settles.
	const runRandomPick = useCallback(async (): Promise<void> => {
		if (randomBusyRef.current) return;
		randomBusyRef.current = true;
		await openRandomPick(router);
		randomBusyRef.current = false;
	}, [router]);

	const openDetails = useCallback(
		(metadataId: string) => {
			router.push(`/details/${metadataId}`);
		},
		[router],
	);

	const openPlayer = useCallback(
		(mediaFileId: string) => {
			router.push(`/player/${mediaFileId}`);
		},
		[router],
	);

	const refreshAll = useCallback(() => {
		detach(discover.refetch());
		detach(continueWatching.refetch());
		detach(popular.refetch());
	}, [continueWatching, discover, popular]);

	const renderBody = (): ReactNode => (
		<View style={loading || failed || slides.length === 0 ? { paddingTop: headerHeight } : undefined}>
			<QueryState
				loading={loading}
				failed={failed}
				onRetry={refreshAll}
				empty={empty}
				icon={Popcorn}
				errorIcon={CloudOff}
				emptyTitle={t().homeEmpty()}
				emptyActionLabel={anyShelfFailed ? t().retryButton() : undefined}
				onEmptyAction={refreshAll}
				skeleton={
					<View style={styles.section}>
						<SkeletonHero />
						<SkeletonRail />
					</View>
				}
			>
				<HomeHero slides={slides} onOpenDetails={openDetails} onPlay={(metadataId) => detach(playMetadata(router, metadataId))} />
				{staleErrorVisible({
					queryFailed: anyShelfFailed,
					hasData: slides.length > 0 || cwItems.length > 0 || (popular.data?.data.length ?? 0) > 0,
				}) ? (
					<Stack gap="sm" style={styles.staleError}>
						<AppText variant="caption">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={refreshAll} />
					</Stack>
				) : null}
				{announcementState.announcement !== undefined && !announcementState.dismissed ? (
					<AnnouncementBanner announcement={announcementState.announcement} serverUrl={serverUrl} onDismiss={announcementState.dismiss} />
				) : null}
				{railsReady ? (
					<HomeRails
						cwItems={cwItems}
						discover={discover}
						popular={popular}
						serverUrl={serverUrl}
						onPlay={openPlayer}
						onOpenDetails={openDetails}
						onCwLongPress={setCwMenuItem}
					/>
				) : null}
			</QueryState>
		</View>
	);

	if (status !== "ready") return null;

	return (
		<Screen
			bleed
			scroll
			refreshControl={
				<RefreshControl
					refreshing={discover.isRefetching || continueWatching.isRefetching || popular.isRefetching}
					onRefresh={refreshAll}
					tintColor={colors.accent}
				/>
			}
		>
			<View style={styles.root}>
				<View style={styles.headerOverlay} onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
					<ScreenHeader title={t().homeHeaderTitle()} brandLogo>
						<ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
							<Chip
								label={t().homeSubCategories()}
								glass
								blurTarget={blurTargetRef}
								icon={<ChevronDown size={iconSize.sm} color={colors.textPrimary} />}
								onPress={() => router.push("/libraries")}
							/>
							<Chip label={t().homeSubCollections()} glass blurTarget={blurTargetRef} onPress={() => router.push("/collections")} />
							<Chip label={t().homeSubUpcoming()} glass blurTarget={blurTargetRef} onPress={() => router.push("/upcoming")} />
							<Chip
								label={t().homeRandomPick()}
								glass
								blurTarget={blurTargetRef}
								icon={<Shuffle size={iconSize.sm} color={colors.textPrimary} />}
								onPress={() => detach(runRandomPick())}
							/>
						</ScrollView>
					</ScreenHeader>
				</View>
				<BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
					{renderBody()}
				</BlurTargetView>
			</View>
			{cwMenuItem !== null ? (
				<CwActionsDialog
					item={cwMenuItem}
					busy={cwMutation.isPending}
					onPick={(kind) => {
						cwMutation.mutate({ item: cwMenuItem, kind });
					}}
					onClose={() => {
						setCwMenuItem(null);
					}}
				/>
			) : null}
		</Screen>
	);
}
