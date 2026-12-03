import { useMutation, useQuery } from "@tanstack/react-query";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import SkipForward from "lucide-react-native/icons/skip-forward";
import type { ReactNode } from "react";
import { View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { detailsStyles } from "@/components/details/details-styles";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { showToast } from "@/components/ui/toast-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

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
