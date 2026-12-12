import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { useWatchedToggle } from "@/common/features/details/use-watched-toggle";
import { t } from "@/common/i18n/messages";
import { TvActionPill } from "@/platforms/tv/screens/details/tv-action-pill";

export function TvWatchedButton({
	metadataId,
	fileIds,
	isWatched,
}: {
	metadataId: string;
	fileIds: string[];
	isWatched: boolean | undefined;
}): ReactNode {
	const { watched, pending, toggle } = useWatchedToggle(metadataId, fileIds, isWatched);
	if (watched === null || fileIds.length === 0) return null;

	return (
		<TvActionPill
			label={watched ? t().detailsUnwatchAction() : t().detailsWatchedAction()}
			icon={CircleCheck}
			active={watched}
			disabled={pending}
			onPress={toggle}
		/>
	);
}
