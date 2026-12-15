import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { useWatchedToggle } from "@/common/features/details/use-watched-toggle";
import { t } from "@/common/i18n/messages";
import { TvActionPill } from "@/platforms/tv/ui/tv-action-pill";

export function TvWatchedButton({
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
	const { watched, pending, toggle } = useWatchedToggle(metadataId, fileIds, isWatched, wholeSeries);
	if (watched === null || (!wholeSeries && fileIds.length === 0)) return null;

	return (
		<TvActionPill
			compact
			label={watched ? t().detailsUnwatchAction() : t().detailsWatchedAction()}
			icon={CircleCheck}
			active={watched}
			disabled={pending}
			onPress={toggle}
		/>
	);
}
