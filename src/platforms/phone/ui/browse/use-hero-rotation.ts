import { useIsFocused } from "expo-router";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { AppState, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

const HERO_ROTATION_MS = 6000;

interface UseHeroRotationOptions<T> {
	count: number;
	pageWidth: number;
	listRef: RefObject<FlatList<T> | null>;
	intervalMs?: number;
}

interface UseHeroRotationResult {
	activeIndex: number;
	onDotPress: (index: number) => void;
	onMomentumScrollEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
	onScrollBeginDrag: () => void;
}

export function useHeroRotation<T>({
	count,
	pageWidth,
	listRef,
	intervalMs = HERO_ROTATION_MS,
}: UseHeroRotationOptions<T>): UseHeroRotationResult {
	const [heroIndex, setHeroIndex] = useState(0);
	const [isAppActive, setIsAppActive] = useState(() => AppState.currentState === "active");
	const isFocused = useIsFocused();
	const rotationRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const isDragPausedRef = useRef(false);
	const activeIndex = count === 0 ? 0 : heroIndex % count;
	const isGated = !(isFocused && isAppActive);

	useEffect(() => {
		const subscription = AppState.addEventListener("change", (state) => {
			setIsAppActive(state === "active");
		});
		return () => {
			subscription.remove();
		};
	}, []);

	const startRotation = useCallback(() => {
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		rotationRef.current = null;
		if (count < 2 || isGated || isDragPausedRef.current) return;
		rotationRef.current = setInterval(() => {
			setHeroIndex((index) => index + 1);
		}, intervalMs);
	}, [count, intervalMs, isGated]);

	const stopRotation = useCallback(() => {
		isDragPausedRef.current = true;
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		rotationRef.current = null;
	}, []);

	useEffect(() => {
		startRotation();
		return () => {
			if (rotationRef.current !== null) clearInterval(rotationRef.current);
		};
	}, [startRotation]);

	useEffect(() => {
		if (isGated) return;
		listRef.current?.scrollToOffset({ offset: activeIndex * pageWidth, animated: true });
	}, [activeIndex, listRef, pageWidth, isGated]);

	const goToIndex = useCallback(
		(index: number) => {
			isDragPausedRef.current = false;
			setHeroIndex(index);
			startRotation();
		},
		[startRotation],
	);

	const onMomentumScrollEnd = useCallback(
		(event: NativeSyntheticEvent<NativeScrollEvent>) => {
			goToIndex(Math.round(event.nativeEvent.contentOffset.x / pageWidth));
		},
		[goToIndex, pageWidth],
	);

	return {
		activeIndex,
		onDotPress: goToIndex,
		onMomentumScrollEnd,
		onScrollBeginDrag: stopRotation,
	};
}
