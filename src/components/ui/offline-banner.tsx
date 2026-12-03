import { onlineManager } from "@tanstack/react-query";
import WifiOff from "lucide-react-native/icons/wifi-off";
import { type ReactNode, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "@/i18n/messages";
import { fontFamily } from "@/lib/fonts";
import { iconSize, radius, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	banner: {
		position: "absolute",
		left: spacing.lg,
		right: spacing.lg,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.sm,
		paddingVertical: spacing.sm,
		borderRadius: radius.full,
		zIndex: 90,
	},
	label: {
		fontSize: typography.label,
		fontFamily: fontFamily.label,
	},
});

function subscribe(callback: () => void): () => void {
	return onlineManager.subscribe(callback);
}

function isOnline(): boolean {
	return onlineManager.isOnline();
}

export function OfflineBanner(): ReactNode | null {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const online = useSyncExternalStore(subscribe, isOnline, isOnline);
	if (online) return null;
	return (
		<View style={[styles.banner, { backgroundColor: colors.warning, bottom: insets.bottom + 56 }]}>
			<WifiOff size={iconSize.xs} color={colors.background} />
			<AppText style={[styles.label, { color: colors.background }]}>{t().errorOffline()}</AppText>
		</View>
	);
}
