import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { useWatchedToggle } from "@/common/features/details/use-watched-toggle";
import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { ActionItem } from "@/platforms/phone/ui/details/details-actions";
import { iconSize } from "@/platforms/phone/ui/tokens";

export function WatchedToggle({
	metadataId,
	fileIds,
	isWatched,
	wholeSeries = false,
}: {
	metadataId: string;
	fileIds: string[];
	isWatched: boolean | undefined;
	wholeSeries?: boolean;
}): ReactNode {
	const { colors } = useTheme();
	const { watched, pending, toggle } = useWatchedToggle(metadataId, fileIds, isWatched, wholeSeries);
	if (watched === null || (!wholeSeries && fileIds.length === 0)) return null;

	return (
		<ActionItem
			icon={<CircleCheck size={iconSize.lg} color={watched ? colors.accent : colors.textPrimary} />}
			label={watched ? t().detailsUnwatchAction() : t().detailsWatchedAction()}
			active={watched}
			disabled={pending}
			onPress={toggle}
		/>
	);
}
