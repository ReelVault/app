import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { create } from "zustand";

export const useTvRailStore = create<{ overHero: boolean }>(() => ({ overHero: false }));

/**
 * For a screen that opens on a full-screen hero: the rail has no backing while the hero is on screen.
 * The screen reports when it scrolls the hero away or back.
 */
export function useRailHero(): (visible: boolean) => void {
	const visibleRef = useRef(true);
	useFocusEffect(
		useCallback(() => {
			useTvRailStore.setState({ overHero: visibleRef.current });
			return () => useTvRailStore.setState({ overHero: false });
		}, []),
	);
	return useCallback((visible: boolean) => {
		visibleRef.current = visible;
		useTvRailStore.setState({ overHero: visible });
	}, []);
}
