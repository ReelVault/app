import { useCallback, useSyncExternalStore } from "react";

import { findActiveMarker, isNearEnd, playNextEpisode, type SkipMarker } from "@/common/features/player/player-logic";
import type { usePlayerScreen } from "@/common/features/player/use-player-screen";

type Player = ReturnType<typeof usePlayerScreen>;

export function useTvSkipPrompts(player: Player) {
	const { router, clock, ended, markers, nextEpisode, shownDuration, readCurrentSeconds, applySeek, skippedMarkersRef } = player;

	const readActiveMarker = useCallback(
		(): SkipMarker | null => (ended ? null : findActiveMarker(markers, readCurrentSeconds())),
		[ended, markers, readCurrentSeconds],
	);

	const readSkipActive = useCallback((): boolean => readActiveMarker() !== null, [readActiveMarker]);

	const readNextVisible = useCallback(
		(): boolean => !ended && isNearEnd(shownDuration, nextEpisode, readCurrentSeconds()),
		[ended, nextEpisode, readCurrentSeconds, shownDuration],
	);

	const skipVisible = useSyncExternalStore(clock.subscribe, readSkipActive);
	const nextVisible = useSyncExternalStore(clock.subscribe, readNextVisible);

	const playNext = useCallback(() => {
		playNextEpisode(router, nextEpisode);
	}, [nextEpisode, router]);

	const skipActiveMarker = useCallback((): boolean => {
		const marker = readActiveMarker();
		if (marker === null) return false;
		skippedMarkersRef.current.add(marker.id);
		applySeek(marker.endSeconds);
		return true;
	}, [applySeek, readActiveMarker, skippedMarkersRef]);

	const activatePrompt = useCallback((): void => {
		if (skipActiveMarker()) return;
		if (readNextVisible()) playNext();
	}, [playNext, readNextVisible, skipActiveMarker]);

	return { skipVisible, nextVisible, playNext, activatePrompt, skipActiveMarker };
}
