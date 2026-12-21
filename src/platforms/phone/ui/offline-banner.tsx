import WifiOff from "lucide-react-native/icons/wifi-off";
import type { ReactNode } from "react";
import { Animated, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { t } from "@/common/i18n/messages";
import { fontFamily } from "@/common/lib/fonts";
import { useTheme } from "@/common/lib/theme-context";
import { useOfflineNoticeAnimation } from "@/common/ui/offline-banner";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";

import { iconSize, radius, spacing, typography } from "./tokens";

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

/** Says once that the app went offline, then gets out of the way. Remounting (offline again) shows it again. */
export function OfflineBanner(): ReactNode {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const { visible, opacity } = useOfflineNoticeAnimation();
	if (!visible) return null;
	return (
		<Animated.View pointerEvents="none" style={[styles.anchor, { top: insets.top + spacing.sm, opacity }]}>
			<Row gap="sm" align="center" justify="center" style={[styles.pill, { backgroundColor: colors.warning }]}>
				<WifiOff size={iconSize.xs} color={colors.background} />
				<AppText style={[styles.label, { color: colors.background }]}>{t().errorOffline()}</AppText>
			</Row>
		</Animated.View>
	);
}

/** Where a toast sits while the banner shows: banner top + pill height + the same gap below it. */
export const offlineBannerStackTop = spacing.sm + (2 * spacing.xs + (typography.label + spacing.xs)) + spacing.sm;
