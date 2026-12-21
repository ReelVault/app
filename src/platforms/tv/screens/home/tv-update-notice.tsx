import { useRouter } from "expo-router";
import Download from "lucide-react-native/icons/download";
import PackageCheck from "lucide-react-native/icons/package-check";
import type { ReactNode } from "react";
import { View } from "react-native";

import type { AppRelease } from "@/common/features/app-update/release";
import { updateProgressPercent } from "@/common/features/app-update/update-phase";
import type { UpdatePhase } from "@/common/features/app-update/update-store";
import { useAppUpdate } from "@/common/features/app-update/use-app-update";
import { t } from "@/common/i18n/messages";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvText } from "@/platforms/tv/ui/tv-text";

function noticeLabel(phase: UpdatePhase, available: AppRelease, ready: boolean): string {
	if (ready) return t().updatesInstallReady(available.version);
	if (phase.status === "downloading") return t().updatesDownloading(Math.round(updateProgressPercent(phase)));
	if (phase.status === "verifying") return t().updatesVerifyingShort();
	if (phase.status === "installing") return t().updatesInstallingShort();
	return t().updatesAvailableBadge(available.version);
}

export function TvUpdateNotice(): ReactNode {
	const router = useRouter();
	const { update, phase } = useAppUpdate();
	const available = update;
	if (available === undefined) return null;
	const ready = phase.status === "ready" && phase.release.version === available.version;
	const label = noticeLabel(phase, available, ready);

	return (
		<View style={{ position: "absolute", top: tvMetrics.safeTop, right: tvMetrics.safeX, zIndex: 20 }}>
			<TvFocusable ring={false} scale={1.04} borderRadius={999} onPress={() => router.push("/updates")}>
				{({ focused }) => (
					<View
						style={{
							flexDirection: "row",
							alignItems: "center",
							gap: 10,
							paddingHorizontal: 20,
							height: tvSize(44),
							borderRadius: 999,
							backgroundColor: focused ? tvColors.focusFill : tvColors.surfaceElevated,
						}}
					>
						{ready ? (
							<PackageCheck size={tvSize(20)} color={focused ? tvColors.focusText : tvColors.online} />
						) : (
							<Download size={tvSize(20)} color={focused ? tvColors.focusText : tvColors.accent} />
						)}
						<TvText variant="label" color={focused ? tvColors.focusText : tvColors.textPrimary}>
							{label}
						</TvText>
					</View>
				)}
			</TvFocusable>
		</View>
	);
}
