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
import { StyleSheet, type TextLayoutEvent, View } from "react-native";
import Animated, { interpolate, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { queryClient } from "@/common/api/queries/query-client";
import { genresQueryOptions } from "@/common/features/browse/genre-hooks";
import { collectionsQueryOptions, librariesQueryOptions, watchlistQueryOptions } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { preferencesQueryOptions } from "@/common/features/settings/hooks";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { withAlpha } from "@/common/lib/color";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { isRouteVisible, pathnameForRouteKey, routeMetaForPathname } from "@/common/lib/route-manifest";
import { BrandLogo, ClapperIcon } from "@/common/ui/brand-logo";

import { tvColors, tvMetrics, tvSize } from "./tokens";
import { TvAvatar } from "./tv-avatar";
import { TvFocusRegion, type TvFocusRegionHandle } from "./tv-focus-region";
import { TvFocusable } from "./tv-focusable";
import { useTvRailStore } from "./tv-rail-store";
import { RAIL_INSET, RAIL_ITEM_WIDTH, RAIL_LABEL_END, RAIL_LABEL_GAP, railExpandedWidth } from "./tv-side-rail-layout";
import { TvText } from "./tv-text";

type RailKey = "search" | "home" | "libraries" | "collections" | "playlists" | "watchlist" | "settings" | "profile";

interface RailEntry {
	key: RailKey;
	label: string;
	icon: LucideIcon;
	active: boolean;
	onPress: () => void;
}

interface MeasuredLabel {
	label: string;
	width: number;
}

const RAIL_MANIFEST_KEYS: Record<RailKey, string> = {
	search: "(main)/search",
	home: "(main)/home",
	libraries: "libraries",
	collections: "collections/index",
	playlists: "playlists/index",
	watchlist: "(main)/watchlist",
	settings: "settings",
	profile: "(main)/profile",
};

function isRailRoute(routeKey: string): boolean {
	return routeMetaForPathname("tv", pathnameForRouteKey(routeKey))?.chrome === "rail";
}

const PANEL_RADIUS = tvSize(16);
const LOGO_ICON_SIZE = tvSize(36);
const LOGO_WORDMARK_SIZE = tvSize(28);
const ITEM_HEIGHT = tvSize(48);
const ITEM_RADIUS = 999;
const ICON_SIZE = tvSize(20);
const ICON_INSET = (RAIL_ITEM_WIDTH - ICON_SIZE) / 2;
const AVATAR_SIZE = tvSize(28);
const AVATAR_INSET = (RAIL_ITEM_WIDTH - AVATAR_SIZE) / 2;
const ACTIVE_BAR_HEIGHT = tvSize(20);
const ACTIVE_BAR_WIDTH = tvSize(3);
const EXPANSION_MS = 160;
const COLLAPSE_DELAY_MS = 80;
const PREFETCH_DEBOUNCE_MS = 250;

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
		width: RAIL_ITEM_WIDTH,
	},
	item: {
		width: RAIL_ITEM_WIDTH,
		height: ITEM_HEIGHT,
		flexDirection: "row",
		alignItems: "center",
		borderRadius: ITEM_RADIUS,
	},
	highlightCap: {
		position: "absolute",
		left: 0,
		top: 0,
		width: RAIL_ITEM_WIDTH,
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
		paddingLeft: RAIL_LABEL_GAP,
		paddingRight: RAIL_LABEL_END,
	},
	measure: {
		position: "absolute",
		left: 0,
		top: 0,
		opacity: 0,
	},
});

function railForeground(focused: boolean, active: boolean): string {
	if (focused) return tvColors.focusText;
	return active ? tvColors.textPrimary : tvColors.textSecondary;
}

// Every destination prefetches through its hook's own query options, so a landed prefetch is served
// from cache without changing the destination's loading or error states.
async function prefetchRailDestination(key: RailKey, profileId: string | undefined): Promise<void> {
	try {
		if (key === "watchlist") {
			await queryClient.infiniteQuery(watchlistQueryOptions);
			return;
		}
		if (key === "libraries") {
			await queryClient.query(librariesQueryOptions());
			return;
		}
		if (key === "collections") {
			await queryClient.infiniteQuery(collectionsQueryOptions());
			return;
		}
		if (key === "search") {
			await queryClient.query(genresQueryOptions());
			return;
		}
		if (key === "settings" && profileId !== undefined) {
			await queryClient.query(preferencesQueryOptions(profileId));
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
	const highlightTravel = expandedItemWidth - RAIL_ITEM_WIDTH;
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
	const { navigation } = useMeNavigation();
	const [focusedKey, setFocusedKey] = useState<RailKey>();
	const expanded = focusedKey !== undefined;
	const overHero = useTvRailStore((state) => state.overHero);
	const expansion = useSharedValue(0);
	const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const regionRef = useRef<TvFocusRegionHandle>(null);
	const [measuredLabels, setMeasuredLabels] = useState<Partial<Record<RailKey, MeasuredLabel>>>({});

	const recordLabelWidth = useCallback((key: RailKey, label: string, event: TextLayoutEvent) => {
		const width = Math.ceil(event.nativeEvent.lines[0]?.width ?? 0);
		setMeasuredLabels((current) => {
			const previous = current[key];
			if (previous?.label === label && previous.width === width) return current;
			return { ...current, [key]: { label, width } };
		});
	}, []);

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
	const handleSettingsPress = useCallback(() => router.push(pathnameForRouteKey("settings")), [router]);
	const handleProfilePress = useCallback(() => router.replace(pathnameForRouteKey("(main)/profile")), [router]);
	const handleSearchPress = useCallback(() => router.replace(pathnameForRouteKey("(main)/search")), [router]);
	const handleHomePress = useCallback(() => router.replace(pathnameForRouteKey("(main)/home")), [router]);
	const handleCollectionsPress = useCallback(() => router.push(pathnameForRouteKey("collections/index")), [router]);
	const handleLibrariesPress = useCallback(() => router.push(pathnameForRouteKey("libraries")), [router]);
	const handlePlaylistsPress = useCallback(() => router.push(pathnameForRouteKey("playlists/index")), [router]);
	const handleWatchlistPress = useCallback(() => router.replace(pathnameForRouteKey("(main)/watchlist")), [router]);
	const mainEntries = useMemo<readonly RailEntry[]>(() => {
		const entries: RailEntry[] = [
			{
				key: "search",
				label: t().tabSearch(),
				icon: Search,
				active: pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.search),
				onPress: handleSearchPress,
			},
			{
				key: "home",
				label: t().tabHome(),
				icon: House,
				active: pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.home),
				onPress: handleHomePress,
			},
			{
				key: "libraries",
				label: t().librariesTitle(),
				icon: Folders,
				active: pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.libraries),
				onPress: handleLibrariesPress,
			},
			{
				key: "collections",
				label: t().collectionsTitle(),
				icon: LibraryBig,
				active: pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.collections),
				onPress: handleCollectionsPress,
			},
			{
				key: "playlists",
				label: t().playlistsTitle(),
				icon: ListVideo,
				active: pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.playlists),
				onPress: handlePlaylistsPress,
			},
			{
				key: "watchlist",
				label: t().tabMyList(),
				icon: ListChecks,
				active: pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.watchlist),
				onPress: handleWatchlistPress,
			},
		];
		return entries.filter(
			(entry) => isRailRoute(RAIL_MANIFEST_KEYS[entry.key]) && isRouteVisible("tv", RAIL_MANIFEST_KEYS[entry.key], navigation),
		);
	}, [
		navigation,
		pathname,
		handleSearchPress,
		handleHomePress,
		handleLibrariesPress,
		handleCollectionsPress,
		handlePlaylistsPress,
		handleWatchlistPress,
	]);
	const settingsVisible = isRouteVisible("tv", RAIL_MANIFEST_KEYS.settings, navigation);
	const profileVisible = isRouteVisible("tv", RAIL_MANIFEST_KEYS.profile, navigation);
	const profileName = activeProfile?.name ?? "?";
	const measuredEntries = useMemo<ReadonlyArray<{ key: RailKey; label: string }>>(
		() => [
			...mainEntries.map((entry) => ({ key: entry.key, label: entry.label })),
			...(settingsVisible ? [{ key: "settings" as const, label: t().tabSettings() }] : []),
			...(profileVisible ? [{ key: "profile" as const, label: profileName }] : []),
		],
		[mainEntries, settingsVisible, profileVisible, profileName],
	);
	const longestLabelWidth = measuredEntries.reduce((widest, entry) => {
		const measured = measuredLabels[entry.key];
		return measured?.label === entry.label ? Math.max(widest, measured.width) : widest;
	}, 0);
	const expandedWidth = railExpandedWidth(longestLabelWidth);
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
		<>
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
					{settingsVisible ? (
						<RailItem
							itemKey="settings"
							label={t().tabSettings()}
							active={pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.settings)}
							inset={ICON_INSET}
							expandedItemWidth={expandedItemWidth}
							expansion={expansion}
							icon={Settings}
							onPress={handleSettingsPress}
							onLeave={leaveRail}
							onItemFocus={handleItemFocus}
							onItemBlur={handleItemBlur}
						/>
					) : null}
					{profileVisible ? (
						<RailItem
							itemKey="profile"
							label={profileName}
							active={pathname === pathnameForRouteKey(RAIL_MANIFEST_KEYS.profile)}
							inset={AVATAR_INSET}
							expandedItemWidth={expandedItemWidth}
							expansion={expansion}
							leading={avatar}
							onPress={handleProfilePress}
							onLeave={leaveRail}
							onItemFocus={handleItemFocus}
							onItemBlur={handleItemBlur}
						/>
					) : null}
				</View>
			</TvFocusRegion>
			<View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.measure}>
				{measuredEntries.map((entry) => (
					<TvText
						key={entry.key}
						variant="label"
						numberOfLines={1}
						onTextLayout={(event) => recordLabelWidth(entry.key, entry.label, event)}
					>
						{entry.label}
					</TvText>
				))}
			</View>
		</>
	);
}
