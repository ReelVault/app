import { usePathname, useRouter } from "expo-router";
import Download from "lucide-react-native/icons/download";
import PackageCheck from "lucide-react-native/icons/package-check";
import X from "lucide-react-native/icons/x";
import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { updateProgressPercent } from "@/common/features/app-update/update-phase";
import { useAppUpdate } from "@/common/features/app-update/use-app-update";
import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { useOfflineBannerVisible } from "@/common/ui/offline-banner";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { offlineBannerStackTop } from "@/platforms/phone/ui/offline-banner";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { iconSize, layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

// Nothing may cover the picture or the subtitles.
const PLAYER_ROUTES = ["/player/", "/offline-player"];

const labelLineHeight = typography.label + spacing.xs;

/** Banner height from its paddings and tallest row content, so a toast can sit below it. */
export const updateBannerHeight =
	2 * spacing.sm + Math.max(labelLineHeight, 2 * spacing.xs + labelLineHeight, iconSize.sm + 2 * spacing.xs);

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
	label: {
		lineHeight: labelLineHeight,
	},
	action: {
		...rowStyle({ gap: "xs", align: "center" }),
		paddingHorizontal: spacing.sm,
		paddingVertical: spacing.xs,
		borderRadius: radius.sm,
	},
	dismiss: {
		padding: spacing.xs,
	},
});

function bannerLabel(phase: ReturnType<typeof useAppUpdate>["phase"], ready: boolean): string {
	if (ready) return t().updateInstall();
	if (phase.status === "downloading") return `${updateProgressPercent(phase).toFixed(0)}%`;
	if (phase.status === "verifying") return t().updatesVerifyingShort();
	if (phase.status === "installing") return t().updatesInstallingShort();
	return t().updateDownload();
}

function BannerIcon({ ready, busy, color }: { ready: boolean; busy: boolean; color: string }): ReactNode {
	if (busy) return <ActivityIndicator size="small" color={color} />;
	if (ready) return <PackageCheck size={iconSize.xs} color={color} />;
	return <Download size={iconSize.xs} color={color} />;
}

export function useUpdateBannerVisible(): boolean {
	const pathname = usePathname();
	const { update } = useAppUpdate();
	return update !== undefined && pathname !== "/updates" && !PLAYER_ROUTES.some((route) => pathname.startsWith(route));
}

export function UpdateBanner(): ReactNode {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const router = useRouter();
	const bannerVisible = useUpdateBannerVisible();
	const offlineVisible = useOfflineBannerVisible();
	const { update, phase, dismiss, download, install } = useAppUpdate();
	if (update === undefined || !bannerVisible) return null;

	const busy = phase.status === "downloading" || phase.status === "verifying" || phase.status === "installing";
	const ready = phase.status === "ready" && phase.release.version === update.version;
	const label = bannerLabel(phase, ready);

	const onAction = (): void => {
		if (busy) {
			router.push("/updates");
			return;
		}
		if (ready) {
			install();
			return;
		}
		download();
	};

	return (
		<Row
			gap="sm"
			align="center"
			style={[
				styles.banner,
				{
					top: insets.top + (offlineVisible ? offlineBannerStackTop : spacing.sm),
					backgroundColor: colors.surfaceElevated,
					borderColor: colors.border,
				},
			]}
		>
			<AppPressable accessibilityRole="link" style={styles.message} onPress={() => router.push("/updates")}>
				<AppText variant="label" style={styles.label}>
					{t().updateAvailable(update.version)}
				</AppText>
			</AppPressable>
			<AppPressable accessibilityRole="button" style={[styles.action, { backgroundColor: colors.accent }]} onPress={onAction}>
				<BannerIcon ready={ready} busy={busy} color={colors.background} />
				<AppText variant="label" color={colors.background} style={styles.label}>
					{label}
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
