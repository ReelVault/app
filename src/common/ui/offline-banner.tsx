import { usePathname } from "expo-router";
import WifiOff from "lucide-react-native/icons/wifi-off";
import { type ReactNode, useEffect } from "react";
import { Animated, StyleSheet, useAnimatedValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { hasSavedLibrary } from "@/common/api/queries/query-persister";
import { offlineBannerVisible } from "@/common/features/session/offline-view";
import { useSessionStore } from "@/common/features/session/session-store";
import { useOnline } from "@/common/features/session/use-online";
import { t } from "@/common/i18n/messages";
import { fontFamily } from "@/common/lib/fonts";
import { iconSize, radius, spacing, typography } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { Row } from "@/common/ui/row";
import { AppText } from "./app-text";

const SHOWN_MS = 4000;
const FADE_MS = 250;
// Nothing may cover the picture or the subtitles.
const PLAYER_ROUTES = ["/player/", "/offline-player"];

const styles = StyleSheet.create({
	anchor: {
		position: "absolute",
		left: 0,
		right: 0,
		alignItems: "center",
		zIndex: 90,
	},
	pill: {
		paddingHorizontal: spacing.md,
		paddingVertical: spacing.xs,
		borderRadius: radius.full,
	},
	label: {
		fontSize: typography.label,
		lineHeight: typography.label + spacing.xs,
		fontFamily: fontFamily.label,
	},
});

interface OfflineNoticeState {
	dismissed: boolean;
	dismiss: () => void;
	reset: () => void;
}

const useOfflineNoticeStore = create<OfflineNoticeState>()((set) => ({
	dismissed: false,
	dismiss: () => set({ dismissed: true }),
	reset: () => set({ dismissed: false }),
}));

/** Says once that the app went offline, then gets out of the way. Remounting (offline again) shows it again. */
function OfflineNotice(): ReactNode {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const opacity = useAnimatedValue(0);
	const dismissed = useOfflineNoticeStore((state) => state.dismissed);
	const dismiss = useOfflineNoticeStore((state) => state.dismiss);

	useEffect(() => {
		const animation = Animated.sequence([
			Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true }),
			Animated.delay(SHOWN_MS),
			Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
		]);
		animation.start(({ finished }) => {
			if (finished) dismiss();
		});
		return () => animation.stop();
	}, [opacity, dismiss]);

	if (dismissed) return null;
	return (
		<Animated.View pointerEvents="none" style={[styles.anchor, { top: insets.top + spacing.sm, opacity }]}>
			<Row gap="sm" align="center" justify="center" style={[styles.pill, { backgroundColor: colors.warning }]}>
				<WifiOff size={iconSize.xs} color={colors.background} />
				<AppText style={[styles.label, { color: colors.background }]}>{t().errorOffline()}</AppText>
			</Row>
		</Animated.View>
	);
}

function useOfflineBaseVisible(): boolean {
	const pathname = usePathname();
	const online = useOnline();
	const serverUnreachable = useSessionStore((state) => state.status === "serverUnreachable");
	const visible = offlineBannerVisible({ online, serverUnreachable, savedLibrary: serverUnreachable && hasSavedLibrary() });
	return visible && !PLAYER_ROUTES.some((route) => pathname.startsWith(route));
}

export function useOfflineBannerVisible(): boolean {
	const baseVisible = useOfflineBaseVisible();
	const dismissed = useOfflineNoticeStore((state) => state.dismissed);
	return baseVisible && !dismissed;
}

/** Where a toast sits while the banner shows: banner top + pill height + the same gap below it. */
export const offlineBannerStackTop = spacing.sm + (2 * spacing.xs + (typography.label + spacing.xs)) + spacing.sm;

export function OfflineBanner(): ReactNode | null {
	const baseVisible = useOfflineBaseVisible();
	const reset = useOfflineNoticeStore((state) => state.reset);

	useEffect(() => {
		if (!baseVisible) reset();
	}, [baseVisible, reset]);

	if (!baseVisible) return null;
	return <OfflineNotice />;
}
