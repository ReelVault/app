import { usePathname } from "expo-router";
import { useEffect } from "react";
import { Animated, useAnimatedValue } from "react-native";
import { create } from "zustand";

import { useOnline } from "@/common/features/session/use-online";

const SHOWN_MS = 4000;
const FADE_MS = 250;
// Nothing may cover the picture or the subtitles.
const PLAYER_ROUTES = ["/player/", "/offline-player"];

interface OfflineNoticeState {
	dismissed: boolean;
	dismiss: () => void;
	reset: () => void;
}

const useOfflineNoticeStore = create<OfflineNoticeState>()((set) => ({
	dismissed: false,
	dismiss: () => set({ dismissed: true }),
	reset: () => set({ dismissed: false }),
}));

function useOfflineBaseVisible(): boolean {
	const pathname = usePathname();
	const online = useOnline();
	return !(online || PLAYER_ROUTES.some((route) => pathname.startsWith(route)));
}

export function useOfflineBannerVisible(): boolean {
	const baseVisible = useOfflineBaseVisible();
	const dismissed = useOfflineNoticeStore((state) => state.dismissed);
	return baseVisible && !dismissed;
}

/** Shared notice lifecycle for the per-surface banners: shows once while offline, then dismisses itself. */
export function useOfflineNoticeAnimation(): { visible: boolean; opacity: Animated.Value } {
	const baseVisible = useOfflineBaseVisible();
	const dismissed = useOfflineNoticeStore((state) => state.dismissed);
	const dismiss = useOfflineNoticeStore((state) => state.dismiss);
	const reset = useOfflineNoticeStore((state) => state.reset);
	const opacity = useAnimatedValue(0);

	useEffect(() => {
		if (!baseVisible) {
			reset();
			opacity.setValue(0);
		}
	}, [baseVisible, reset, opacity]);

	useEffect(() => {
		let animation: ReturnType<typeof Animated.sequence> | null = null;
		if (baseVisible && !dismissed) {
			animation = Animated.sequence([
				Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true }),
				Animated.delay(SHOWN_MS),
				Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
			]);
			animation.start(({ finished }) => {
				if (finished) dismiss();
			});
		}
		return () => animation?.stop();
	}, [baseVisible, dismissed, opacity, dismiss]);

	return { visible: baseVisible && !dismissed, opacity };
}
