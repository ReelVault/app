import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from "react-native";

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
	const rotationRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const activeIndex = count === 0 ? 0 : heroIndex % count;

	const startRotation = useCallback(() => {
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		if (count < 2) return;
		rotationRef.current = setInterval(() => {
			setHeroIndex((index) => index + 1);
		}, intervalMs);
	}, [count, intervalMs]);

	const stopRotation = useCallback(() => {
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
		listRef.current?.scrollToOffset({ offset: activeIndex * pageWidth, animated: true });
	}, [activeIndex, listRef, pageWidth]);

	const goToIndex = useCallback(
		(index: number) => {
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
