import { useCallback, useEffect, useRef } from "react";

export function useDebouncedCallback<Args extends readonly unknown[]>(
	callback: (...args: Args) => void,
	delayMs: number,
): (...args: Args) => void {
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(
		() => () => {
			if (timerRef.current !== null) clearTimeout(timerRef.current);
		},
		[],
	);
	return useCallback(
		(...args: Args) => {
			if (timerRef.current !== null) clearTimeout(timerRef.current);
			timerRef.current = setTimeout(() => {
				timerRef.current = null;
				callback(...args);
			}, delayMs);
		},
		[callback, delayMs],
	);
}
