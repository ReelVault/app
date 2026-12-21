import { usePathname } from "expo-router";
import CheckCircle2 from "lucide-react-native/icons/check-circle-2";
import Info from "lucide-react-native/icons/info";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { noop } from "@/common/lib/noop";
import { useToastStore } from "@/common/lib/toast-store";
import { useOfflineBannerVisible } from "@/common/ui/offline-banner";
import { useToastAnnouncement } from "@/common/ui/use-toast-announcement";

import { tvColors, tvMetrics, tvSize } from "./tokens";
import { tvOfflineBannerStackTop } from "./tv-offline-banner";
import { TvText } from "./tv-text";

const PLAYER_ROUTES = ["/player", "/offline-player"] as const;

const styles = StyleSheet.create({
	anchor: {
		position: "absolute",
		left: 0,
		right: 0,
		alignItems: "center",
		zIndex: 100,
	},
	toast: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		maxWidth: "70%",
		paddingHorizontal: 24,
		paddingVertical: 12,
		borderWidth: 1,
		borderRadius: 999,
	},
	message: {
		flexShrink: 1,
	},
});

const ICONS = { success: CheckCircle2, error: TriangleAlert, info: Info } as const;
const TINTS = { success: tvColors.success, error: tvColors.danger, info: tvColors.accent } as const;

/** TV counterpart of the phone ToastHost: the store's only TV renderer; on the fullscreen player only errors show. */
export function TvToastHost(): ReactNode {
	const pathname = usePathname();
	const insets = useSafeAreaInsets();
	const toast = useToastStore((state) => state.toast);
	const dismiss = useToastStore((state) => state.dismiss);
	const bannerVisible = useOfflineBannerVisible();
	useToastAnnouncement(toast);

	useEffect(() => {
		if (!toast) return noop;
		const timer = setTimeout(dismiss, 3200);
		return () => clearTimeout(timer);
	}, [toast, dismiss]);

	const onPlayerRoute = PLAYER_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
	if (!toast || (onPlayerRoute && toast.variant !== "error")) return null;
	const Icon = ICONS[toast.variant];

	return (
		<View
			pointerEvents="none"
			accessibilityLiveRegion={toast.variant === "error" ? "assertive" : "polite"}
			accessibilityRole={toast.variant === "error" ? "alert" : "text"}
			style={[styles.anchor, { top: insets.top + (bannerVisible ? tvOfflineBannerStackTop : tvMetrics.safeTop) }]}
		>
			<View style={[styles.toast, { backgroundColor: tvColors.surfaceElevated, borderColor: tvColors.border }]}>
				<Icon size={tvSize(20)} color={TINTS[toast.variant]} />
				<TvText variant="body" color={tvColors.textPrimary} style={styles.message} numberOfLines={3}>
					{toast.message}
				</TvText>
			</View>
		</View>
	);
}
