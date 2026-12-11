import { useCallback, useEffect, useState } from "react";
import { clampSeekTarget, formatTime } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { createSeekToastStore } from "./seek-toast-store";

export function useTvSeekToast(applySeek: (target: number) => void, readCurrentSeconds: () => number, shownDuration: number) {
	const [store] = useState(() => createSeekToastStore());

	useEffect(() => () => store.dispose(), [store]);

	const seekByWithToast = useCallback(
		(deltaSeconds: number) => {
			const target = readCurrentSeconds() + deltaSeconds;
			applySeek(target);
			store.show({
				label: deltaSeconds < 0 ? t().playerSeekBack() : t().playerSeekForward(),
				time: formatTime(clampSeekTarget(target, shownDuration)),
			});
		},
		[applySeek, readCurrentSeconds, shownDuration, store],
	);

	return { seekToastStore: store, seekByWithToast };
}
