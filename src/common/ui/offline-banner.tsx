import WifiOff from "lucide-react-native/icons/wifi-off";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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

const styles = StyleSheet.create({
	banner: {
		position: "absolute",
		left: spacing.lg,
		right: spacing.lg,
		paddingVertical: spacing.sm,
		borderRadius: radius.full,
		zIndex: 90,
	},
	label: {
		fontSize: typography.label,
		fontFamily: fontFamily.label,
	},
});

export function OfflineBanner(): ReactNode | null {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const online = useOnline();
	const serverUnreachable = useSessionStore((state) => state.status === "serverUnreachable");
	const visible = offlineBannerVisible({ online, serverUnreachable, savedLibrary: serverUnreachable && hasSavedLibrary() });
	if (!visible) return null;
	return (
		<Row gap="sm" align="center" justify="center" style={[styles.banner, { backgroundColor: colors.warning, bottom: insets.bottom + 56 }]}>
			<WifiOff size={iconSize.xs} color={colors.background} />
			<AppText style={[styles.label, { color: colors.background }]}>{t().errorOffline()}</AppText>
		</Row>
	);
}
