import type { Announcement, ContinueWatchingItem } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BlurTargetView } from "expo-blur";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { openURL } from "expo-linking";
import { useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Clock from "lucide-react-native/icons/clock";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Info from "lucide-react-native/icons/info";
import Pin from "lucide-react-native/icons/pin";
import Play from "lucide-react-native/icons/play";
import Popcorn from "lucide-react-native/icons/popcorn";
import Star from "lucide-react-native/icons/star";
import X from "lucide-react-native/icons/x";
import { type ComponentRef, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import type { MediaCardModel } from "@/components/browse/media-card";
import { MediaRow } from "@/components/browse/media-row";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { PagerDots } from "@/components/ui/pager-dots";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { Row } from "@/components/ui/row";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SkeletonHero, SkeletonRail } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { useAnnouncement } from "@/features/announcement/use-announcement";
import { useContinueWatching, useDiscover, usePopular, useServerUrl } from "@/features/browse/hooks";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withAlpha } from "@/lib/color";
import { detach } from "@/lib/detach";
import { fontFamily } from "@/lib/fonts";
import { type MediaCardLike, resolveImageUrl, toCardItem } from "@/lib/media-images";
import { iconSize, layout, overlay, radius, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const HERO_ROTATION_MS = 6000;
const HERO_SLIDES_MAX = 5;
const CW_CARD_WIDTH = 210;
const HTTP_URL_REGEX = /^https?:\/\//i;
const TRAILING_SLASH_REGEX = /\/+$/;

type CwActionKind = "pin" | "unpin" | "watched" | "reset" | "dismiss";

type CwActionRunner = (item: ContinueWatchingItem) => Promise<unknown>;

const cwActions: Record<CwActionKind, CwActionRunner> = {
	pin: (item) => reelvault.me.pinContinueWatching(item.metadata.id),
	unpin: (item) => reelvault.me.unpinContinueWatching(item.metadata.id),
	watched: (item) =>
		reelvault.me.updatePlaybackProgress(item.mediaFileId, { position: item.duration > 0 ? item.duration : Number.MAX_SAFE_INTEGER }),
	reset: (item) => reelvault.me.resetPlaybackProgress(item.mediaFileId),
	dismiss: (item) => reelvault.me.dismissContinueWatching(item.metadata.id),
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
	cwPin: {
		position: "absolute",
		top: spacing.sm,
		right: spacing.sm,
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
			return;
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

function cwEpisodeLabel(item: ContinueWatchingItem): string | undefined {
	const episode = item.episode;
	if (episode === null) return undefined;
	const prefix = `S${episode.seasonNumber}:E${episode.episodeNumber}`;
	return episode.title === null ? prefix : `${prefix} • ${episode.title}`;
}

function buildHeroSlides(
	serverUrl: string | undefined,
	discover: ReturnType<typeof useDiscover>["data"] | undefined,
	cwItems: readonly ContinueWatchingItem[],
): HeroSlide[] {
	const source = discover?.recommendations ?? [];
	const slides: HeroSlide[] = [];
	for (const item of source.slice(0, HERO_SLIDES_MAX)) {
		const backdrop =
			item.images.find((image) => image.data !== null && image.imageType === "backdrop") ??
			item.images.find((image) => image.data !== null);
		slides.push({
			key: `rec-${item.id}`,
			metadataId: item.id,
			title: item.title,
			releaseDate: item.releaseDate.slice(0, 4),
			seasonsLabel: item.type === "tv_show" ? t().metaSeries() : t().metaMovie(),
			rating: item.rating.avgScore > 0 ? item.rating.avgScore : undefined,
			backdropUrl:
				backdrop?.data !== undefined && backdrop.data !== null
					? resolveImageUrl(serverUrl, backdrop.data.id, { width: 1000, cacheKey: backdrop.data.updatedAt })
					: undefined,
		});
	}
	if (slides.length > 0) return slides;
	for (const item of cwItems.slice(0, HERO_SLIDES_MAX)) {
		slides.push({
			key: `cw-${item.mediaFileId}`,
			metadataId: item.metadata.id,
			title: item.metadata.title,
			releaseDate: undefined,
			seasonsLabel: cwEpisodeLabel(item),
			rating: undefined,
			backdropUrl: item.backdropId === null ? undefined : resolveImageUrl(serverUrl, item.backdropId, { width: 1000 }),
		});
	}
	return slides;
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
	const episodeLabel = cwEpisodeLabel(item);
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
					/>
				) : null}
				<View style={styles.playCircle}>
					<View style={styles.playTriangle} />
				</View>
				{item.pinned ? (
					<View style={styles.cwPin}>
						<Pin size={iconSize.xs} color={colors.accent} />
					</View>
				) : null}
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
			<AppButton
				label={item.pinned ? t().cwUnpin() : t().cwPin()}
				variant="ghost"
				disabled={busy}
				onPress={() => onPick(item.pinned ? "unpin" : "pin")}
			/>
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
	const [heroIndex, setHeroIndex] = useState(0);
	const rotationRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const heroScrollRef = useRef<FlatList<HeroSlide>>(null);
	const activeIndex = slides.length === 0 ? 0 : heroIndex % slides.length;

	const startRotation = useCallback(() => {
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		if (slides.length < 2) return;
		rotationRef.current = setInterval(() => {
			setHeroIndex((index) => index + 1);
		}, HERO_ROTATION_MS);
	}, [slides.length]);

	const stopRotation = useCallback(() => {
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		rotationRef.current = null;
	}, []);

	useEffect(() => {
		startRotation();
		return () => {
			if (rotationRef.current !== null) clearInterval(rotationRef.current);
		};
	}, [startRotation]);

	useEffect(() => {
		heroScrollRef.current?.scrollToOffset({ offset: activeIndex * windowWidth, animated: true });
	}, [activeIndex, windowWidth]);

	const onDotPress = useCallback(
		(index: number) => {
			setHeroIndex(index);
			startRotation();
		},
		[startRotation],
	);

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
				onScrollBeginDrag={stopRotation}
				onMomentumScrollEnd={(event) => {
					setHeroIndex(Math.round(event.nativeEvent.contentOffset.x / windowWidth));
					startRotation();
				}}
				renderItem={({ item: slide }) => (
					<AppPressable style={[styles.hero, { width: windowWidth, height: heroHeight }]} onPress={() => onOpenDetails(slide.metadataId)}>
						{slide.backdropUrl !== undefined ? (
							<Image
								source={{ uri: slide.backdropUrl }}
								style={StyleSheet.absoluteFill}
								contentFit="cover"
								transition={250}
								recyclingKey={slide.key}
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
											{slide.rating.toFixed(1)}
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
	const [headerHeight, setHeaderHeight] = useState(0);

	const cwItems = useMemo(() => continueWatching.data?.data ?? [], [continueWatching.data]);
	const loading = discover.isLoading || continueWatching.isLoading;
	const failed = discover.isError;
	const slides = useMemo(() => buildHeroSlides(serverUrl, discover.data, cwItems), [serverUrl, discover.data, cwItems]);

	const cwMutation = useMutation({
		mutationFn: ({ item, kind }: { item: ContinueWatchingItem; kind: CwActionKind }) => cwActions[kind](item),
		onSuccess: (_result, { item }) => {
			setCwMenuItem(null);
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
			detach(queryClient.invalidateQueries({ queryKey: queryKeys.details(item.metadata.id) }));
		},
	});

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

	const playHero = useCallback(
		async (metadataId: string) => {
			try {
				const view = await reelvault.metadata.getDetailsView(metadataId);
				const defaultFile = view.mediaFiles.find((file) => file.isDefault) ?? view.mediaFiles.at(0);
				const mediaFileId = view.smartPlay?.mediaFileId ?? defaultFile?.id;
				if (mediaFileId === undefined) openDetails(metadataId);
				else openPlayer(mediaFileId);
			} catch {
				openDetails(metadataId);
			}
		},
		[openDetails, openPlayer],
	);

	const refreshAll = useCallback(() => {
		detach(discover.refetch());
		detach(continueWatching.refetch());
		detach(popular.refetch());
	}, [continueWatching, discover, popular]);

	const renderRails = (): ReactNode => {
		const toCards = (items: readonly MediaCardLike[]): MediaCardModel[] => items.map((item) => toCardItem(serverUrl, item));
		const recentlyMovies = toCards(discover.data?.recentlyAddedMovies ?? []);
		const recentlyShows = toCards(discover.data?.recentlyAddedShows ?? []);
		const forYou = (discover.data?.recommendations.slice(HERO_SLIDES_MAX) ?? []).map((item) => toCardItem(serverUrl, item));
		const popularItems = (popular.data?.data ?? []).map((item) => toCardItem(serverUrl, item));
		const mediaSection = (title: string, items: readonly MediaCardModel[]): ReactNode =>
			items.length > 0 ? (
				<View style={styles.section}>
					<MediaRow title={title} items={items} onPressItem={openDetails} />
				</View>
			) : null;
		return (
			<>
				{cwItems.length > 0 ? (
					<View style={styles.section}>
						<AppText variant="heading" style={styles.sectionHeader}>
							{t().homeContinueWatching()}
						</AppText>
						<CwRail items={cwItems} serverUrl={serverUrl} onPlay={(item) => openPlayer(item.mediaFileId)} onLongPress={setCwMenuItem} />
					</View>
				) : null}
				{mediaSection(t().homePopular(), popularItems)}
				{mediaSection(t().homeRecommendations(), forYou)}
				{mediaSection(t().homeRecentlyAddedMovies(), recentlyMovies)}
				{mediaSection(t().homeRecentlyAddedShows(), recentlyShows)}
			</>
		);
	};

	const renderBody = (): ReactNode => (
		<View style={loading || failed || slides.length === 0 ? { paddingTop: headerHeight } : undefined}>
			<QueryState
				loading={loading}
				failed={failed}
				onRetry={refreshAll}
				empty={slides.length === 0}
				icon={Popcorn}
				errorIcon={CloudOff}
				emptyTitle={t().homeEmpty()}
				skeleton={
					<View style={styles.section}>
						<SkeletonHero />
						<SkeletonRail />
					</View>
				}
			>
				<HomeHero slides={slides} onOpenDetails={openDetails} onPlay={(metadataId) => detach(playHero(metadataId))} />
				{announcementState.announcement !== undefined && !announcementState.dismissed ? (
					<AnnouncementBanner announcement={announcementState.announcement} serverUrl={serverUrl} onDismiss={announcementState.dismiss} />
				) : null}
				{renderRails()}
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
