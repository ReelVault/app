import WifiOff from "lucide-react-native/icons/wifi-off";
import type { ReactNode } from "react";
import { Animated, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { t } from "@/common/i18n/messages";
import { useOfflineNoticeAnimation } from "@/common/ui/offline-banner";

import { tvColors, tvFont, tvMetrics, tvSize } from "./tokens";
import { TvText } from "./tv-text";

const PILL_VERTICAL_PADDING = tvSize(6);

const styles = StyleSheet.create({
	anchor: {
		position: "absolute",
		left: 0,
		right: 0,
		alignItems: "center",
		zIndex: 90,
	},
	pill: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: tvMetrics.gap,
		paddingHorizontal: tvMetrics.rowGap,
		paddingVertical: PILL_VERTICAL_PADDING,
		borderRadius: 999,
	},
});

/** TV counterpart of the phone OfflineBanner, sized from the TV tokens instead of the phone scale. */
export function TvOfflineBanner(): ReactNode {
	const insets = useSafeAreaInsets();
	const { visible, opacity } = useOfflineNoticeAnimation();
	if (!visible) return null;
	return (
		<Animated.View pointerEvents="none" style={[styles.anchor, { top: insets.top + tvMetrics.gap, opacity }]}>
			<Animated.View style={[styles.pill, { backgroundColor: tvColors.warning }]}>
				<WifiOff size={tvSize(20)} color={tvColors.background} />
				<TvText variant="label" color={tvColors.background}>
					{t().errorOffline()}
				</TvText>
			</Animated.View>
		</Animated.View>
	);
}

/** Where a toast sits while the banner shows: banner top + pill height + the same gap below it. */
export const tvOfflineBannerStackTop = tvMetrics.gap + (2 * PILL_VERTICAL_PADDING + (tvFont.label + 5)) + tvMetrics.gap;
