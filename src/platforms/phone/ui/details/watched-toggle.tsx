import type { MetadataState } from "@reelvault/sdk/common";
import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";

import { useWatchedToggle } from "@/common/features/details/use-watched-toggle";
import { useTheme } from "@/common/lib/theme-context";
import { ActionItem } from "@/platforms/phone/ui/details/details-actions";
import { iconSize } from "@/platforms/phone/ui/tokens";

export function WatchedToggle({
	metadataId,
	fileIds,
	watchStatus,
	wholeSeries = false,
}: {
	metadataId: string;
	fileIds: string[];
	watchStatus: MetadataState["status"] | undefined;
	wholeSeries?: boolean;
}): ReactNode {
	const { colors } = useTheme();
	const { watched, label, pending, toggle } = useWatchedToggle(metadataId, fileIds, watchStatus, wholeSeries);
	if (watched === null || label === null || (!wholeSeries && fileIds.length === 0)) return null;

	return (
		<ActionItem
			icon={<CircleCheck size={iconSize.lg} color={watched ? colors.accent : colors.textPrimary} />}
			label={label}
			active={watched}
			disabled={pending}
			onPress={toggle}
		/>
	);
}
