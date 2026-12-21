import { useMutation, useQuery } from "@tanstack/react-query";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import SkipForward from "lucide-react-native/icons/skip-forward";
import type { ReactNode } from "react";
import { View } from "react-native";

import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { iconSize } from "@/platforms/phone/ui/tokens";

function invalidateNextUpQueries(): void {
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.nextUpRules }));
	detach(queryClient.invalidateQueries({ queryKey: ["series-preferences"] }));
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
}

export function SeriesProgress({ metadataId, metadataType }: { metadataId: string; metadataType: string }): ReactNode {
	const { colors } = useTheme();
	const ready = useSessionStore((state) => state.status === "ready");
	const isSeries = metadataType === "tv_show";
	const progressQuery = useQuery({
		queryKey: queryKeys.seriesProgress(metadataId),
		queryFn: () => reelvault.me.getSeriesProgress(metadataId),
		enabled: ready && isSeries,
	});
	const progress = progressQuery.data;
	if (!isSeries) return null;
	if (progress === undefined) {
		if (!progressQuery.isError) return null;
		return (
			<View style={detailsStyles.section}>
				<AppText variant="heading">{t().detailsSeriesProgress()}</AppText>
				<AppText variant="body" color={colors.textMuted}>
					{t().errorGeneric()}
				</AppText>
				<AppButton label={t().retryButton()} variant="tonal" onPress={() => detach(progressQuery.refetch())} />
			</View>
		);
	}
	if (progress.total === 0) return null;
	return (
		<View style={detailsStyles.section}>
			<AppText variant="heading">{t().detailsSeriesProgress()}</AppText>
			<AppText variant="body" color={colors.textMuted}>
				{t().detailsSeriesProgressValue(progress.watched, progress.total)}
			</AppText>
			<View style={[detailsStyles.progressTrack, { backgroundColor: colors.surfaceElevated }]}>
				<View
					style={[
						detailsStyles.progressFill,
						{ width: `${Math.min(100, Math.max(0, progress.percent))}%`, backgroundColor: colors.accent },
					]}
				/>
			</View>
			{staleErrorVisible({ queryFailed: progressQuery.isError, hasData: true }) ? (
				<>
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(progressQuery.refetch())} />
				</>
			) : null}
		</View>
	);
}

export function NextUpControls({ metadataId, metadataType }: { metadataId: string; metadataType: string }): ReactNode {
	const { colors } = useTheme();
	const ready = useSessionStore((state) => state.status === "ready");
	const isSeries = metadataType === "tv_show";
	const rulesQuery = useQuery({
		queryKey: ["series-preferences", metadataId],
		queryFn: () => reelvault.me.getSeriesPreferences(metadataId),
		enabled: ready && isSeries,
	});
	const rejectMutation = useMutation({
		mutationFn: async (rejected: boolean) => {
			await reelvault.me.updateSeriesPreferences(metadataId, { nextUp: { rejected } });
		},
		onSuccess: invalidateNextUpQueries,
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const rewatchMutation = useMutation({
		mutationFn: async (rewatch: boolean) => {
			await reelvault.me.updateSeriesPreferences(metadataId, { nextUp: { rewatch } });
		},
		onSuccess: invalidateNextUpQueries,
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const preferences = rulesQuery.data;
	if (!isSeries) return null;
	if (preferences === undefined) {
		if (!rulesQuery.isError) return null;
		return (
			<View style={detailsStyles.section}>
				<AppText variant="body" color={colors.textMuted}>
					{t().errorGeneric()}
				</AppText>
				<AppButton label={t().retryButton()} variant="tonal" onPress={() => detach(rulesQuery.refetch())} />
			</View>
		);
	}
	const { rejected, rewatch } = preferences.nextUp;
	return (
		<View style={detailsStyles.section}>
			{staleErrorVisible({ queryFailed: rulesQuery.isError, hasData: true }) ? (
				<>
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(rulesQuery.refetch())} />
				</>
			) : null}
			<AppButton
				label={rejected ? t().detailsNextUpRestore() : t().detailsNextUpReject()}
				variant="ghost"
				icon={<SkipForward size={iconSize.md} color={colors.textPrimary} />}
				loading={rejectMutation.isPending}
				onPress={() => rejectMutation.mutate(!rejected)}
			/>
			<AppButton
				label={rewatch ? t().detailsRewatchClear() : t().detailsRewatchMark()}
				variant="ghost"
				icon={<RotateCcw size={iconSize.md} color={colors.textPrimary} />}
				loading={rewatchMutation.isPending}
				onPress={() => rewatchMutation.mutate(!rewatch)}
			/>
		</View>
	);
}
