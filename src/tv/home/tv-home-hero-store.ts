import { create } from "zustand";
import type { HomeHeroItem } from "./tv-home-model";

interface TvHomeHeroStore {
	focusedHero: HomeHeroItem | undefined;
	setFocusedHero: (focusedHero: HomeHeroItem | undefined) => void;
	resetFocusedHero: () => void;
}

export const useTvHomeHeroStore = create<TvHomeHeroStore>()((set) => ({
	focusedHero: undefined,
	setFocusedHero: (focusedHero) => set({ focusedHero }),
	resetFocusedHero: () => set({ focusedHero: undefined }),
}));

export function useHomeHero(seed: HomeHeroItem | undefined): HomeHeroItem | undefined {
	const focusedHero = useTvHomeHeroStore((state) => state.focusedHero);
	return focusedHero ?? seed;
}
