import { useCallback, useEffect, useRef, useState } from "react";

import { noop } from "@/common/lib/noop";

const CONTROLS_HIDE_DELAY_MS = 4000;
const CONTROLS_MIN_VISIBLE_MS = 500;

export function useTvControlsVisibility(holdVisible: boolean) {
	const [visible, setVisible] = useState(true);
	const hideDeadlineRef = useRef(0);
	const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const clearHideTimer = useCallback(() => {
		if (hideTimerRef.current !== null) clearTimeout(hideTimerRef.current);
		hideTimerRef.current = null;
	}, []);

	const scheduleHideTimer = useCallback(() => {
		clearHideTimer();
		if (hideDeadlineRef.current === 0) hideDeadlineRef.current = Date.now() + CONTROLS_HIDE_DELAY_MS;
		const remainingMs = hideDeadlineRef.current - Date.now();
		hideTimerRef.current = setTimeout(
			() => {
				hideTimerRef.current = null;
				setVisible(false);
			},
			Math.max(CONTROLS_MIN_VISIBLE_MS, remainingMs),
		);
	}, [clearHideTimer]);

	const reveal = useCallback(() => {
		hideDeadlineRef.current = Date.now() + CONTROLS_HIDE_DELAY_MS;
		setVisible(true);
		if (!holdVisible) scheduleHideTimer();
	}, [holdVisible, scheduleHideTimer]);

	const hide = useCallback(() => {
		clearHideTimer();
		setVisible(false);
	}, [clearHideTimer]);

	useEffect(() => {
		if (!visible || holdVisible) return noop;
		scheduleHideTimer();
		return clearHideTimer;
	}, [visible, holdVisible, clearHideTimer, scheduleHideTimer]);

	useEffect(() => {
		return clearHideTimer;
	}, [clearHideTimer]);

	return { visible, reveal, hide };
}
