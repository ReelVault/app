import { LinearGradient } from "expo-linear-gradient";
import { usePathname, useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import Folders from "lucide-react-native/icons/folders";
import House from "lucide-react-native/icons/house";
import LibraryBig from "lucide-react-native/icons/library-big";
import ListChecks from "lucide-react-native/icons/list-checks";
import ListVideo from "lucide-react-native/icons/list-video";
import Search from "lucide-react-native/icons/search";
import Settings from "lucide-react-native/icons/settings";
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { interpolate, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { cardImagesInclude, collectionListFields, libraryFields, metadataCardFields, watchlistFields } from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { withAlpha } from "@/common/lib/color";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { BrandLogo, ClapperIcon } from "@/common/ui/brand-logo";
import { TvAvatar } from "./tv-avatar";
import { TvFocusRegion, type TvFocusRegionHandle } from "./tv-focus-region";
import { TvFocusable } from "./tv-focusable";
import { useTvRailStore } from "./tv-rail-store";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

type RailKey = "search" | "home" | "libraries" | "collections" | "playlists" | "watchlist" | "settings" | "profile";

interface RailEntry {
	key: RailKey;
	label: string;
	icon: LucideIcon;
	active: boolean;
	onPress: () => void;
}

const LABEL_CHAR_WIDTH = 8.4;
const PANEL_RADIUS = 16;
const LOGO_ICON_SIZE = 36;
const LOGO_WORDMARK_SIZE = 28;
const RAIL_INSET = 8;
const ITEM_HEIGHT = 48;
const ITEM_RADIUS = 999;
const ITEM_WIDTH = tvMetrics.railWidth - RAIL_INSET * 2;
const ICON_SIZE = 20;
const ICON_INSET = (ITEM_WIDTH - ICON_SIZE) / 2;
const AVATAR_SIZE = 28;
const AVATAR_INSET = (ITEM_WIDTH - AVATAR_SIZE) / 2;
const LABEL_GAP = 12;
const LABEL_END = 16;
const ACTIVE_BAR_HEIGHT = 20;
const ACTIVE_BAR_WIDTH = 3;
const EXPANSION_MS = 160;
const COLLAPSE_DELAY_MS = 80;
const PREFETCH_DEBOUNCE_MS = 250;
const WATCHLIST_PAGE_SIZE = 36;
const COLLECTIONS_PAGE_SIZE = 40;
const GENRES_STALE_TIME = 600_000;
const COLLECTIONS_STALE_TIME = 60_000;

const styles = StyleSheet.create({
	logo: {
		position: "absolute",
		top: tvMetrics.safeTop,
		left: 0,
		right: 0,
		alignItems: "center",
		height: LOGO_WORDMARK_SIZE,
		justifyContent: "center",
	},
	logoExpanded: {
		position: "absolute",
	},
	rail: {
		position: "absolute",
		top: 0,
		bottom: 0,
		left: 0,
		zIndex: 10,
		paddingLeft: RAIL_INSET,
		paddingRight: RAIL_INSET,
		paddingTop: tvMetrics.safeTop,
		paddingBottom: tvMetrics.safeBottom,
	},
	fade: {
		position: "absolute",
		top: 0,
		bottom: 0,
		left: 0,
		width: tvMetrics.contentX,
	},
	scrim: {
		position: "absolute",
		top: 0,
		bottom: 0,
		left: 0,
		right: 0,
		backgroundColor: tvColors.surface,
		borderTopRightRadius: PANEL_RADIUS,
		borderBottomRightRadius: PANEL_RADIUS,
	},
	group: {
		gap: 4,
	},
	centerGroup: {
		flex: 1,
		justifyContent: "center",
	},
	hitArea: {
		width: ITEM_WIDTH,
	},
	item: {
		width: ITEM_WIDTH,
		height: ITEM_HEIGHT,
		flexDirection: "row",
		alignItems: "center",
		borderRadius: ITEM_RADIUS,
	},
	highlightCap: {
		position: "absolute",
		left: 0,
		top: 0,
		width: ITEM_WIDTH,
		height: ITEM_HEIGHT,
		borderRadius: ITEM_RADIUS,
		backgroundColor: tvColors.focusFill,
	},
	highlightFill: {
		position: "absolute",
		left: ITEM_HEIGHT / 2,
		top: 0,
		height: ITEM_HEIGHT,
		backgroundColor: tvColors.focusFill,
	},
	activeBar: {
		position: "absolute",
		left: 0,
		top: (ITEM_HEIGHT - ACTIVE_BAR_HEIGHT) / 2,
		width: ACTIVE_BAR_WIDTH,
		height: ACTIVE_BAR_HEIGHT,
		borderRadius: ACTIVE_BAR_WIDTH,
		backgroundColor: tvColors.accent,
	},
	label: {
		position: "absolute",
		top: 0,
		bottom: 0,
		justifyContent: "center",
		paddingLeft: LABEL_GAP,
		paddingRight: LABEL_END,
	},
});

function railForeground(focused: boolean, active: boolean): string {
	if (focused) return tvColors.focusText;
	return active ? tvColors.textPrimary : tvColors.textSecondary;
}

// Mirrors fetchWatchlistPage in common/features/browse/hooks.ts; the hook's page fetch is not exported.
async function fetchWatchlistPage(page: number) {
	const entries = await reelvault.me.getWatchlist({
		fields: watchlistFields,
		sortBy: "createdAt",
		sortOrder: "desc",
		page,
		limit: WATCHLIST_PAGE_SIZE,
	});
	const paging = { page: entries.page, totalPages: entries.totalPages, total: entries.total };
	const metadataIds = entries.data.map((entry) => entry.metadataId);
	if (metadataIds.length === 0) return { ...paging, data: [] };
	// limit covers every id on the page, whatever the server default is.
	const cards = await reelvault.metadata.getAll({
		metadataIds: metadataIds.join(","),
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		limit: metadataIds.length,
	});
	const byId = new Map(cards.data.map((card) => [card.id, card]));
	// Watchlist entry order wins; titles missing from the catalog drop out.
	const data = metadataIds.flatMap((metadataId) => {
		const card = byId.get(metadataId);
		return card === undefined ? [] : [card];
	});
	return { ...paging, data };
}

type WatchlistPage = Awaited<ReturnType<typeof fetchWatchlistPage>>;

// Mirrors fetchCollectionsPage in common/features/browse/hooks.ts with no name filter.
function fetchCollectionsPage(page: number) {
	return reelvault.collections.getAll({
		page,
		limit: COLLECTIONS_PAGE_SIZE,
		fields: collectionListFields,
	});
}

type CollectionsPage = Awaited<ReturnType<typeof fetchCollectionsPage>>;

// Keys, fetchers and staleTimes mirror the destination screens' hooks exactly, so a landed prefetch is
// served from cache without changing the destination's loading or error states.
async function prefetchRailDestination(key: RailKey, profileId: string | undefined): Promise<void> {
	try {
		if (key === "watchlist") {
			await queryClient.infiniteQuery({
				queryKey: queryKeys.watchlist,
				initialPageParam: 1,
				getNextPageParam: (last: WatchlistPage) => (last.page < last.totalPages ? last.page + 1 : undefined),
				queryFn: ({ pageParam }: { pageParam: number }) => fetchWatchlistPage(pageParam),
			});
			return;
		}
		if (key === "libraries") {
			await queryClient.query({ queryKey: queryKeys.libraries, queryFn: () => reelvault.libraries.getAll({ fields: libraryFields }) });
			return;
		}
		if (key === "collections") {
			await queryClient.infiniteQuery({
				queryKey: queryKeys.collections,
				initialPageParam: 1,
				getNextPageParam: (last: CollectionsPage, allPages: CollectionsPage[]) =>
					last.page < last.totalPages ? allPages.length + 1 : undefined,
				queryFn: ({ pageParam }: { pageParam: number }) => fetchCollectionsPage(pageParam),
				staleTime: COLLECTIONS_STALE_TIME,
			});
			return;
		}
		if (key === "search") {
			await queryClient.query({
				queryKey: ["genres", "list"],
				queryFn: () => reelvault.genres.getAll({ limit: 100, sortBy: "name", sortOrder: "asc" }),
				staleTime: GENRES_STALE_TIME,
			});
			return;
		}
		if (key === "settings" && profileId !== undefined) {
			await queryClient.query({
				queryKey: [...queryKeys.me, "preferences", profileId],
				queryFn: () => reelvault.profiles.getPreferences(profileId),
			});
		}
	} catch {
		// A failed prefetch leaves the destination to load (and fail) exactly as it would without it.
		noop();
	}
}

interface RailItemProps {
	itemKey: RailKey;
	label: string;
	active: boolean;
	inset: number;
	expandedItemWidth: number;
	expansion: SharedValue<number>;
	icon?: LucideIcon;
	leading?: ReactNode;
	onPress: () => void;
	onLeave: () => void;
	onItemFocus: (key: RailKey) => void;
	onItemBlur: (key: RailKey) => void;
}

const RailItem = memo(function RailItem({
	label,
	active,
	itemKey,
	inset,
	expandedItemWidth,
	expansion,
	icon: Icon,
	leading,
	onPress,
	onLeave,
	onItemFocus,
	onItemBlur,
}: RailItemProps) {
	const labelStyle = useAnimatedStyle(() => ({ opacity: expansion.value }));
	// The pill is composed of two fixed caps and a stretched fill so it can reach the expanded width by transform alone, with no layout pass per frame.
	const highlightTravel = expandedItemWidth - ITEM_WIDTH;
	const highlightFillStyle = useAnimatedStyle(() => ({
		transform: [{ scaleX: expansion.value }],
		transformOrigin: "left center",
	}));
	const highlightCapStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: interpolate(expansion.value, [0, 1], [0, highlightTravel]) }],
	}));
	const leadingSize = Icon !== undefined ? ICON_SIZE : AVATAR_SIZE;
	const labelLeft = inset + leadingSize;
	return (
		<View style={styles.hitArea}>
			<TvFocusable
				testID={`tv-rail-${itemKey}`}
				ring={false}
				scale={1}
				accessibilityState={{ selected: active }}
				borderRadius={ITEM_RADIUS}
				accessibilityLabel={label}
				onPress={() => {
					onPress();
					onLeave();
				}}
				onFocus={() => onItemFocus(itemKey)}
				onBlur={() => onItemBlur(itemKey)}
			>
				{({ focused }) => {
					const foreground = railForeground(focused, active);
					return (
						<View style={[styles.item, { paddingLeft: inset }]}>
							{focused && (
								<>
									<View pointerEvents="none" style={styles.highlightCap} />
									<Animated.View pointerEvents="none" style={[styles.highlightFill, { width: highlightTravel }, highlightFillStyle]} />
									<Animated.View pointerEvents="none" style={[styles.highlightCap, highlightCapStyle]} />
								</>
							)}
							{active && !focused ? <View style={styles.activeBar} /> : null}
							{Icon !== undefined ? <Icon size={ICON_SIZE} color={foreground} /> : leading}
							<Animated.View
								pointerEvents="none"
								style={[styles.label, labelStyle, { left: labelLeft, width: expandedItemWidth - labelLeft }]}
							>
								<TvText variant="label" numberOfLines={1} color={foreground}>
									{label}
								</TvText>
							</Animated.View>
						</View>
					);
				}}
			</TvFocusable>
		</View>
	);
});

export function TvSideRail() {
	const router = useRouter();
	const pathname = usePathname();
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const [focusedKey, setFocusedKey] = useState<RailKey>();
	const expanded = focusedKey !== undefined;
	const overHero = useTvRailStore((state) => state.overHero);
	const expansion = useSharedValue(0);
	const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const regionRef = useRef<TvFocusRegionHandle>(null);

	const clearPendingCollapse = useCallback(() => {
		if (collapseTimerRef.current !== null) clearTimeout(collapseTimerRef.current);
		collapseTimerRef.current = null;
	}, []);

	const clearPendingPrefetch = useCallback(() => {
		if (prefetchTimerRef.current !== null) clearTimeout(prefetchTimerRef.current);
		prefetchTimerRef.current = null;
	}, []);

	useEffect(() => {
		expansion.set(withTiming(expanded ? 1 : 0, { duration: EXPANSION_MS }));
	}, [expanded, expansion]);

	useEffect(() => {
		return () => {
			clearPendingCollapse();
			clearPendingPrefetch();
		};
	}, [clearPendingCollapse, clearPendingPrefetch]);

	const handleItemFocus = useCallback(
		(key: RailKey) => {
			clearPendingCollapse();
			setFocusedKey(key);
			clearPendingPrefetch();
			prefetchTimerRef.current = setTimeout(() => {
				prefetchTimerRef.current = null;
				detach(prefetchRailDestination(key, activeProfile?.id));
			}, PREFETCH_DEBOUNCE_MS);
		},
		[clearPendingCollapse, clearPendingPrefetch, activeProfile?.id],
	);
	// Blur fires before the next item's focus on a D-pad move; delaying the collapse avoids a collapse/re-expand flicker within the rail.
	const handleItemBlur = useCallback(
		(key: RailKey) => {
			clearPendingCollapse();
			clearPendingPrefetch();
			collapseTimerRef.current = setTimeout(() => {
				collapseTimerRef.current = null;
				setFocusedKey((current) => (current === key ? undefined : current));
			}, COLLAPSE_DELAY_MS);
		},
		[clearPendingCollapse, clearPendingPrefetch],
	);
	// The rail outlives every screen, so focus has to be handed back or the rail stays open over the destination.
	const leaveRail = useCallback(() => detach(regionRef.current?.releaseFocus() ?? Promise.resolve()), []);
	const handleSettingsPress = useCallback(() => router.push("/settings"), [router]);
	const handleProfilePress = useCallback(() => router.replace("/(main)/profile"), [router]);
	const handleSearchPress = useCallback(() => router.replace("/(main)/search"), [router]);
	const handleHomePress = useCallback(() => router.replace("/(main)/home"), [router]);
	const handleCollectionsPress = useCallback(() => router.push("/collections"), [router]);
	const handleLibrariesPress = useCallback(() => router.push("/libraries"), [router]);
	const handlePlaylistsPress = useCallback(() => router.push("/playlists"), [router]);
	const handleWatchlistPress = useCallback(() => router.replace("/(main)/watchlist"), [router]);

	const mainEntries = useMemo<readonly RailEntry[]>(
		() => [
			{
				key: "search",
				label: t().tabSearch(),
				icon: Search,
				active: pathname === "/search",
				onPress: handleSearchPress,
			},
			{ key: "home", label: t().tabHome(), icon: House, active: pathname === "/home", onPress: handleHomePress },
			{
				key: "libraries",
				label: t().librariesTitle(),
				icon: Folders,
				active: pathname === "/libraries",
				onPress: handleLibrariesPress,
			},
			{
				key: "collections",
				label: t().collectionsTitle(),
				icon: LibraryBig,
				active: pathname === "/collections",
				onPress: handleCollectionsPress,
			},
			{
				key: "playlists",
				label: t().playlistsTitle(),
				icon: ListVideo,
				active: pathname === "/playlists",
				onPress: handlePlaylistsPress,
			},
			{
				key: "watchlist",
				label: t().tabMyList(),
				icon: ListChecks,
				active: pathname === "/watchlist",
				onPress: handleWatchlistPress,
			},
		],
		[
			pathname,
			handleSearchPress,
			handleHomePress,
			handleLibrariesPress,
			handleCollectionsPress,
			handlePlaylistsPress,
			handleWatchlistPress,
		],
	);
	const profileName = activeProfile?.name ?? "?";
	const longestLabel = Math.max(
		...[...mainEntries.map((entry) => entry.label), t().tabSettings(), profileName].map((label) => label.length),
	);
	const expandedWidth = RAIL_INSET * 2 + ITEM_WIDTH + LABEL_GAP + Math.ceil(longestLabel * LABEL_CHAR_WIDTH) + LABEL_END;
	const expandedItemWidth = expandedWidth - RAIL_INSET * 2;
	// The rail keeps its expanded width; the scrim grows by transform so expanding never relayouts the items behind it.
	const scrimStyle = useAnimatedStyle(() => ({
		opacity: expansion.value,
		transform: [{ scaleX: interpolate(expansion.value, [0, 1], [tvMetrics.railWidth / expandedWidth, 1]) }],
		transformOrigin: "left center",
	}));
	// The logo row spans the expanded width, so offsetting keeps the clapper centred on the collapsed rail.
	const collapsedLogoStyle = useAnimatedStyle(() => ({
		opacity: 1 - expansion.value,
		transform: [{ translateX: 5 - (expandedWidth - tvMetrics.railWidth) / 2 }],
	}));
	const expandedLogoStyle = useAnimatedStyle(() => ({
		opacity: expansion.value,
		transform: [{ translateX: interpolate(expansion.value, [0, 1], [-(expandedWidth - tvMetrics.railWidth) / 2, 0]) }],
	}));
	const avatar = useMemo(
		() => <TvAvatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={profileName} size={AVATAR_SIZE} />,
		[serverUrl, activeProfile?.avatarUrl, profileName],
	);

	return (
		<TvFocusRegion rail ref={regionRef} pointerEvents="box-none" style={[styles.rail, { width: expandedWidth }]}>
			{/* Rows scrolled sideways pass under the rail; this hides them before they reach its icons. A hero stays bare. */}
			{overHero ? null : (
				<LinearGradient
					pointerEvents="none"
					colors={[tvColors.background, tvColors.background, withAlpha(tvColors.background, 0)]}
					locations={[0, tvMetrics.railWidth / tvMetrics.contentX, 1]}
					start={{ x: 0, y: 0.5 }}
					end={{ x: 1, y: 0.5 }}
					style={styles.fade}
				/>
			)}
			<Animated.View pointerEvents="none" style={[styles.scrim, scrimStyle]} />
			<View pointerEvents="none" style={styles.logo}>
				<Animated.View style={collapsedLogoStyle}>
					<ClapperIcon size={LOGO_ICON_SIZE} />
				</Animated.View>
				<Animated.View style={[styles.logoExpanded, expandedLogoStyle]}>
					<BrandLogo size={LOGO_WORDMARK_SIZE} />
				</Animated.View>
			</View>
			<View pointerEvents="box-none" style={styles.centerGroup}>
				<View pointerEvents="box-none" style={styles.group}>
					{mainEntries.map((entry) => (
						<RailItem
							key={entry.key}
							itemKey={entry.key}
							label={entry.label}
							active={entry.active}
							inset={ICON_INSET}
							expandedItemWidth={expandedItemWidth}
							expansion={expansion}
							icon={entry.icon}
							onPress={entry.onPress}
							onLeave={leaveRail}
							onItemFocus={handleItemFocus}
							onItemBlur={handleItemBlur}
						/>
					))}
				</View>
			</View>
			<View pointerEvents="box-none" style={styles.group}>
				<RailItem
					itemKey="settings"
					label={t().tabSettings()}
					active={pathname === "/settings"}
					inset={ICON_INSET}
					expandedItemWidth={expandedItemWidth}
					expansion={expansion}
					icon={Settings}
					onPress={handleSettingsPress}
					onLeave={leaveRail}
					onItemFocus={handleItemFocus}
					onItemBlur={handleItemBlur}
				/>
				<RailItem
					itemKey="profile"
					label={profileName}
					active={pathname === "/profile"}
					inset={AVATAR_INSET}
					expandedItemWidth={expandedItemWidth}
					expansion={expansion}
					leading={avatar}
					onPress={handleProfilePress}
					onLeave={leaveRail}
					onItemFocus={handleItemFocus}
					onItemBlur={handleItemBlur}
				/>
			</View>
		</TvFocusRegion>
	);
}
