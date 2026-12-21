import type { MetadataState } from "@reelvault/sdk/common";
import CircleCheck from "lucide-react-native/icons/circle-check";
import type { ReactNode } from "react";

import { useWatchedToggle } from "@/common/features/details/use-watched-toggle";
import { TvActionPill } from "@/platforms/tv/ui/tv-action-pill";

export function TvWatchedButton({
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
	const { watched, label, pending, toggle } = useWatchedToggle(metadataId, fileIds, watchStatus, wholeSeries);
	if (watched === null || label === null || (!wholeSeries && fileIds.length === 0)) return null;

	return <TvActionPill compact label={label} icon={CircleCheck} active={watched} disabled={pending} onPress={toggle} />;
}
