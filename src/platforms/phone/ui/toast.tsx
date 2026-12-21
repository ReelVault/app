import CheckCircle2 from "lucide-react-native/icons/check-circle-2";
import Info from "lucide-react-native/icons/info";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { noop } from "@/common/lib/noop";
import { useTheme } from "@/common/lib/theme-context";
import { useToastStore } from "@/common/lib/toast-store";
import { useOfflineBannerVisible } from "@/common/ui/offline-banner";
import { useToastAnnouncement } from "@/common/ui/use-toast-announcement";
import { AppText } from "@/platforms/phone/ui/app-text";
import { offlineBannerStackTop } from "@/platforms/phone/ui/offline-banner";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";
import { updateBannerHeight, useUpdateBannerVisible } from "@/platforms/phone/ui/update-banner";

const styles = StyleSheet.create({
	host: {
		position: "absolute",
		left: spacing.lg,
		right: spacing.lg,
		zIndex: 100,
	},
	toast: {
		...rowStyle({ gap: "sm", align: "center" }),
		borderWidth: layout.hairline,
		borderRadius: radius.md,
		padding: spacing.md,
	},
	message: {
		flex: 1,
	},
});

const ICONS = { success: CheckCircle2, error: TriangleAlert, info: Info } as const;
const TINT_KEYS = { success: "success", error: "danger", info: "accent" } as const;

export function ToastHost(): ReactNode {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const toast = useToastStore((state) => state.toast);
	const dismiss = useToastStore((state) => state.dismiss);
	const offlineVisible = useOfflineBannerVisible();
	const updateVisible = useUpdateBannerVisible();
	useToastAnnouncement(toast);

	useEffect(() => {
		if (!toast) return noop;
		const timer = setTimeout(dismiss, 3200);
		return () => clearTimeout(timer);
	}, [toast, dismiss]);

	if (!toast) return null;
	const Icon = ICONS[toast.variant];
	const tint = colors[TINT_KEYS[toast.variant]];
	const belowTop = offlineVisible ? offlineBannerStackTop : spacing.sm;
	const toastTop = insets.top + belowTop + (updateVisible ? updateBannerHeight + spacing.sm : 0);

	return (
		<View
			pointerEvents="none"
			accessibilityLiveRegion={toast.variant === "error" ? "assertive" : "polite"}
			accessibilityRole={toast.variant === "error" ? "alert" : "text"}
			style={[styles.host, { top: toastTop }]}
		>
			<Animated.View
				entering={FadeInDown.duration(180)}
				exiting={FadeOutUp.duration(160)}
				style={[styles.toast, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
			>
				<Icon size={iconSize.md} color={tint} />
				<AppText style={styles.message} numberOfLines={3}>
					{toast.message}
				</AppText>
			</Animated.View>
		</View>
	);
}
