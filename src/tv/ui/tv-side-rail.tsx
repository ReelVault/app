import { usePathname, useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import House from "lucide-react-native/icons/house";
import LibraryBig from "lucide-react-native/icons/library-big";
import ListChecks from "lucide-react-native/icons/list-checks";
import Search from "lucide-react-native/icons/search";
import Settings from "lucide-react-native/icons/settings";
import { memo, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { interpolate, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { BrandLogo, ClapperIcon } from "@/components/ui/brand-logo";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { TvAvatar } from "./tv-avatar";
import { TvFocusable } from "./tv-focusable";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

type RailKey = "search" | "home" | "collections" | "watchlist" | "settings" | "profile";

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
const ITEM_SCALE = 1.04;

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
	item: {
		height: ITEM_HEIGHT,
		flexDirection: "row",
		alignItems: "center",
		borderRadius: ITEM_RADIUS,
		overflow: "hidden",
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
		flex: 1,
		paddingLeft: LABEL_GAP,
		paddingRight: LABEL_END,
	},
});

function railForeground(focused: boolean, active: boolean): string {
	if (focused) return tvColors.focusText;
	return active ? tvColors.textPrimary : tvColors.textSecondary;
}

interface RailItemProps {
	itemKey: RailKey;
	label: string;
	active: boolean;
	inset: number;
	expansion: SharedValue<number>;
	icon?: LucideIcon;
	leading?: ReactNode;
	onPress: () => void;
	onItemFocus: (key: RailKey) => void;
	onItemBlur: (key: RailKey) => void;
}

const RailItem = memo(function RailItem({
	label,
	active,
	itemKey,
	inset,
	expansion,
	icon: Icon,
	leading,
	onPress,
	onItemFocus,
	onItemBlur,
}: RailItemProps) {
	const labelStyle = useAnimatedStyle(() => ({ opacity: expansion.value }));
	return (
		<TvFocusable
			ring={false}
			scale={ITEM_SCALE}
			borderRadius={ITEM_RADIUS}
			accessibilityLabel={label}
			onPress={onPress}
			onFocus={() => onItemFocus(itemKey)}
			onBlur={() => onItemBlur(itemKey)}
		>
			{({ focused }) => {
				const foreground = railForeground(focused, active);
				return (
					<View style={[styles.item, { paddingLeft: inset, backgroundColor: focused ? tvColors.focusFill : "transparent" }]}>
						{active && !focused ? <View style={styles.activeBar} /> : null}
						{Icon !== undefined ? <Icon size={ICON_SIZE} color={foreground} /> : leading}
						<Animated.View style={[styles.label, labelStyle]}>
							<TvText variant="label" numberOfLines={1} color={foreground}>
								{label}
							</TvText>
						</Animated.View>
					</View>
				);
			}}
		</TvFocusable>
	);
});

export function TvSideRail() {
	const router = useRouter();
	const pathname = usePathname();
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const [focusedKey, setFocusedKey] = useState<RailKey>();
	const expanded = focusedKey !== undefined;
	const expansion = useSharedValue(0);

	useEffect(() => {
		expansion.set(withTiming(expanded ? 1 : 0, { duration: EXPANSION_MS }));
	}, [expanded, expansion]);

	const handleItemFocus = useCallback((key: RailKey) => setFocusedKey(key), []);
	const handleItemBlur = useCallback((key: RailKey) => setFocusedKey((current) => (current === key ? undefined : current)), []);

	const mainEntries = useMemo<readonly RailEntry[]>(
		() => [
			{
				key: "search",
				label: t().tabSearch(),
				icon: Search,
				active: pathname === "/search",
				onPress: () => router.replace("/(main)/search"),
			},
			{ key: "home", label: t().tabHome(), icon: House, active: pathname === "/home", onPress: () => router.replace("/(main)/home") },
			{
				key: "collections",
				label: t().collectionsTitle(),
				icon: LibraryBig,
				active: pathname === "/collections",
				onPress: () => router.push("/collections"),
			},
			{
				key: "watchlist",
				label: t().tabMyList(),
				icon: ListChecks,
				active: pathname === "/watchlist",
				onPress: () => router.replace("/(main)/watchlist"),
			},
		],
		[pathname, router],
	);
	const profileName = activeProfile?.name ?? "?";
	const longestLabel = Math.max(
		...[...mainEntries.map((entry) => entry.label), t().tabSettings(), profileName].map((label) => label.length),
	);
	const expandedWidth = RAIL_INSET * 2 + ITEM_WIDTH + LABEL_GAP + Math.ceil(longestLabel * LABEL_CHAR_WIDTH) + LABEL_END;
	const railStyle = useAnimatedStyle(() => ({
		width: interpolate(expansion.value, [0, 1], [tvMetrics.railWidth, expandedWidth]),
	}));
	const scrimStyle = useAnimatedStyle(() => ({ opacity: expansion.value }));
	const collapsedLogoStyle = useAnimatedStyle(() => ({
		opacity: 1 - expansion.value,
		transform: [{ translateX: 5 }],
	}));
	const expandedLogoStyle = useAnimatedStyle(() => ({ opacity: expansion.value }));
	const avatar = useMemo(
		() => <TvAvatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={profileName} size={AVATAR_SIZE} />,
		[serverUrl, activeProfile?.avatarUrl, profileName],
	);

	return (
		<Animated.View style={[styles.rail, railStyle]}>
			<Animated.View pointerEvents="none" style={[styles.scrim, scrimStyle]} />
			<View pointerEvents="none" style={styles.logo}>
				<Animated.View style={collapsedLogoStyle}>
					<ClapperIcon size={LOGO_ICON_SIZE} />
				</Animated.View>
				<Animated.View style={[styles.logoExpanded, expandedLogoStyle]}>
					<BrandLogo size={LOGO_WORDMARK_SIZE} />
				</Animated.View>
			</View>
			<View style={styles.centerGroup}>
				<View style={styles.group}>
					{mainEntries.map((entry) => (
						<RailItem
							key={entry.key}
							itemKey={entry.key}
							label={entry.label}
							active={entry.active}
							inset={ICON_INSET}
							expansion={expansion}
							icon={entry.icon}
							onPress={entry.onPress}
							onItemFocus={handleItemFocus}
							onItemBlur={handleItemBlur}
						/>
					))}
				</View>
			</View>
			<View style={styles.group}>
				<RailItem
					itemKey="settings"
					label={t().tabSettings()}
					active={pathname === "/settings"}
					inset={ICON_INSET}
					expansion={expansion}
					icon={Settings}
					onPress={() => router.push("/settings")}
					onItemFocus={handleItemFocus}
					onItemBlur={handleItemBlur}
				/>
				<RailItem
					itemKey="profile"
					label={profileName}
					active={pathname === "/profile"}
					inset={AVATAR_INSET}
					expansion={expansion}
					leading={avatar}
					onPress={() => router.replace("/(main)/profile")}
					onItemFocus={handleItemFocus}
					onItemBlur={handleItemBlur}
				/>
			</View>
		</Animated.View>
	);
}
