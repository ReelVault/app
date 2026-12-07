import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";
import { useWatchedToggle } from "@/features/details/use-watched-toggle";
import { t } from "@/i18n/messages";
import { TvActionPill } from "@/tv/details/tv-action-pill";

export function TvWatchedButton({ metadataId, fileIds }: { metadataId: string; fileIds: string[] }): ReactNode {
	const { watched, pending, toggle } = useWatchedToggle(metadataId, fileIds);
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
