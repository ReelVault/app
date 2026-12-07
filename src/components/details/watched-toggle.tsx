import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { ActionItem } from "@/components/details/details-actions";
import { useWatchedToggle } from "@/features/details/use-watched-toggle";
import { t } from "@/i18n/messages";
import { iconSize } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

export function WatchedToggle({ metadataId, fileIds }: { metadataId: string; fileIds: string[] }): ReactNode {
	const { colors } = useTheme();
	const { watched, pending, toggle } = useWatchedToggle(metadataId, fileIds);
	if (watched === null || fileIds.length === 0) return null;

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
