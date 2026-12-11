import { useMutation, useQuery } from "@tanstack/react-query";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import SkipForward from "lucide-react-native/icons/skip-forward";
import type { ReactNode } from "react";
import { View } from "react-native";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { iconSize } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppText } from "@/common/ui/app-text";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";

function invalidateNextUpQueries(): void {
	detach(queryClient.invalidateQueries({ queryKey: ["next-up-rules"] }));
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.continueWatching }));
}

export function SeriesProgress({ metadataId, metadataType }: { metadataId: string; metadataType: string }): ReactNode {
	const { colors } = useTheme();
	const isSeries = metadataType === "tv_show";
	const progressQuery = useQuery({
		queryKey: ["series-progress", metadataId],
		queryFn: () => reelvault.metadata.getProgress(metadataId),
		enabled: isSeries,
	});
	const progress = progressQuery.data;
	if (!isSeries || progress === undefined || progress.total === 0) return null;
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
		</View>
	);
}

export function NextUpControls({ metadataId, metadataType }: { metadataId: string; metadataType: string }): ReactNode {
	const { colors } = useTheme();
	const isSeries = metadataType === "tv_show";
	const rulesQuery = useQuery({
		queryKey: ["next-up-rules"],
		queryFn: () => reelvault.me.getNextUpRules(),
		enabled: isSeries,
	});
	const rejectMutation = useMutation({
		mutationFn: async (rejected: boolean) => {
			if (rejected) {
				await reelvault.me.rejectNextUpSeries(metadataId);
			} else {
				await reelvault.me.restoreNextUpSeries(metadataId);
			}
		},
		onSuccess: invalidateNextUpQueries,
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const rewatchMutation = useMutation({
		mutationFn: async (rewatch: boolean) => {
			if (rewatch) {
				await reelvault.me.markSeriesForRewatch(metadataId);
			} else {
				await reelvault.me.clearSeriesRewatch(metadataId);
			}
		},
		onSuccess: invalidateNextUpQueries,
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const rules = rulesQuery.data;
	if (!isSeries || rules === undefined) return null;
	const rejected = rules.rejectedSeriesIds.includes(metadataId);
	const rewatch = rules.rewatchSeriesIds.includes(metadataId);
	return (
		<View style={detailsStyles.section}>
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
