import { create } from "zustand";

interface TvHomeHeroState {
	slide: number;
	/** Off while the shelves are on screen, where the hero is not visible. */
	rotating: boolean;
	nextSlide: () => void;
	setRotating: (rotating: boolean) => void;
}

/** A store, so a slide change redraws the backdrop and the copy without touching the shelves. */
export const useTvHomeHeroStore = create<TvHomeHeroState>((set) => ({
	slide: 0,
	rotating: true,
	nextSlide: () => set((state) => ({ slide: state.slide + 1 })),
	setRotating: (rotating) => set({ rotating }),
}));
