import { useCallback, useEffect, useState } from "react";
import { clampSeekTarget, formatTime } from "@/features/player/player-logic";
import { t } from "@/i18n/messages";
import { noop } from "@/lib/noop";

const SEEK_TOAST_MS = 1200;

export interface SeekToast {
	label: string;
	time: string;
}

export function useTvSeekToast(applySeek: (target: number) => void, readCurrentSeconds: () => number, shownDuration: number) {
	const [seekToast, setSeekToast] = useState<SeekToast | null>(null);

	useEffect(() => {
		if (seekToast === null) return noop;
		const timer = setTimeout(() => {
			setSeekToast(null);
		}, SEEK_TOAST_MS);
		return () => {
			clearTimeout(timer);
		};
	}, [seekToast]);

	const seekByWithToast = useCallback(
		(deltaSeconds: number) => {
			const target = readCurrentSeconds() + deltaSeconds;
			applySeek(target);
			setSeekToast({
				label: deltaSeconds < 0 ? t().playerSeekBack() : t().playerSeekForward(),
				time: formatTime(clampSeekTarget(target, shownDuration)),
			});
		},
		[applySeek, readCurrentSeconds, shownDuration],
	);

	return { seekToast, seekByWithToast };
}
