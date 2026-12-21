import Check from "lucide-react-native/icons/check";
import Download from "lucide-react-native/icons/download";
import ListPlus from "lucide-react-native/icons/list-plus";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import Share2 from "lucide-react-native/icons/share-2";
import type { ReactNode } from "react";
import { View } from "react-native";

import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { RateIcon } from "@/platforms/phone/ui/details/rate-popover";
import { iconSize } from "@/platforms/phone/ui/tokens";

export function ActionItem({
	icon,
	label,
	onPress,
	disabled = false,
	active = false,
}: {
	icon: ReactNode;
	label: string;
	onPress: () => void;
	disabled?: boolean;
	active?: boolean;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<AppPressable
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ selected: active, disabled }}
			disabled={disabled}
			onPress={onPress}
			style={[detailsStyles.actionItem, disabled && detailsStyles.disabledAction]}
		>
			{icon}
			<AppText variant="caption" color={active ? colors.accent : colors.textPrimary} style={detailsStyles.actionLabel} numberOfLines={1}>
				{label}
			</AppText>
		</AppPressable>
	);
}

interface DetailsActionsProps {
	resumeAvailable: boolean;
	playDisabled: boolean;
	onPlay: () => void;
	inWatchlist: boolean;
	watchlistPending: boolean;
	onToggleWatchlist: () => void;
	rating: number | null;
	onOpenRate: () => void;
	onShare: () => void;
	onAddToPlaylist?: () => void;
	downloadTarget: string | undefined;
	downloadPending: boolean;
	onDownload: (target: string) => void;
	watchedAction: ReactNode;
}

export function DetailsActions({
	resumeAvailable,
	playDisabled,
	onPlay,
	inWatchlist,
	watchlistPending,
	onToggleWatchlist,
	rating,
	onOpenRate,
	onShare,
	onAddToPlaylist,
	downloadTarget,
	downloadPending,
	onDownload,
	watchedAction,
}: DetailsActionsProps): ReactNode {
	const { colors } = useTheme();
	return (
		<View style={detailsStyles.buttons}>
			<View style={detailsStyles.primaryButtons}>
				<AppButton
					label={resumeAvailable ? t().heroResume() : t().detailsPlay()}
					style={detailsStyles.primaryAction}
					disabled={playDisabled}
					icon={<Play size={iconSize.md} color={colors.accent} fill={colors.accent} />}
					onPress={onPlay}
				/>
				<AppButton
					label={inWatchlist ? t().detailsInWatchlist() : t().detailsAddToWatchlist()}
					variant="tonal"
					style={detailsStyles.primaryAction}
					loading={watchlistPending}
					icon={
						inWatchlist ? <Check size={iconSize.md} color={colors.textPrimary} /> : <Plus size={iconSize.md} color={colors.textPrimary} />
					}
					onPress={onToggleWatchlist}
				/>
			</View>
			<View style={detailsStyles.actionRow}>
				<ActionItem
					label={t().detailsRateAction()}
					active={rating !== null}
					icon={<RateIcon rating={rating} color={rating !== null ? colors.accent : colors.textPrimary} />}
					onPress={onOpenRate}
				/>
				<ActionItem label={t().detailsShareAction()} icon={<Share2 size={iconSize.lg} color={colors.textPrimary} />} onPress={onShare} />
				{onAddToPlaylist !== undefined ? (
					<ActionItem
						label={t().playlistAddTo()}
						icon={<ListPlus size={iconSize.lg} color={colors.textPrimary} />}
						onPress={onAddToPlaylist}
					/>
				) : null}
				<ActionItem
					label={t().downloadsDownloadAction()}
					disabled={downloadPending || downloadTarget === undefined}
					icon={<Download size={iconSize.lg} color={colors.textPrimary} />}
					onPress={() => {
						if (downloadTarget !== undefined) onDownload(downloadTarget);
					}}
				/>
				{watchedAction}
			</View>
		</View>
	);
}
