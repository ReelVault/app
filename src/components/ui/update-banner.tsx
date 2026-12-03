import { useRouter } from "expo-router";
import Download from "lucide-react-native/icons/download";
import X from "lucide-react-native/icons/x";
import type { ReactNode } from "react";
import { Linking, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppPressable } from "@/components/ui/app-pressable";
import { Row, rowStyle } from "@/components/ui/row";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	banner: {
		position: "absolute",
		left: spacing.lg,
		right: spacing.lg,
		zIndex: 95,
		borderWidth: layout.hairline,
		borderRadius: radius.md,
		paddingVertical: spacing.sm,
		paddingLeft: spacing.md,
		paddingRight: spacing.xs,
	},
	message: {
		flex: 1,
	},
	download: {
		...rowStyle({ gap: "xs", align: "center" }),
		paddingHorizontal: spacing.sm,
		paddingVertical: spacing.xs,
		borderRadius: radius.sm,
	},
	dismiss: {
		padding: spacing.xs,
	},
});

export function UpdateBanner(): ReactNode {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const router = useRouter();
	const { update, dismiss } = useAppUpdate();
	if (update === undefined) return null;
	return (
		<Row
			gap="sm"
			align="center"
			style={[styles.banner, { top: insets.top + spacing.sm, backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
		>
			<AppPressable accessibilityRole="link" style={styles.message} onPress={() => router.push("/updates")}>
				<AppText variant="label">{t().updateAvailable(update.version)}</AppText>
			</AppPressable>
			<AppPressable
				accessibilityRole="link"
				style={[styles.download, { backgroundColor: colors.accent }]}
				onPress={() => detach(Linking.openURL(update.apkUrl ?? update.releaseUrl))}
			>
				<Download size={iconSize.xs} color={colors.background} />
				<AppText variant="label" color={colors.background}>
					{t().updateDownload()}
				</AppText>
			</AppPressable>
			<AppPressable
				accessibilityRole="button"
				accessibilityLabel={t().announcementDismiss()}
				hitSlop={8}
				style={styles.dismiss}
				onPress={dismiss}
			>
				<X size={iconSize.sm} color={colors.textMuted} />
			</AppPressable>
		</Row>
	);
}
