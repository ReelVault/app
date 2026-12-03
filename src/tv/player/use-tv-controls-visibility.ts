import { useCallback, useEffect, useState } from "react";
import { noop } from "@/lib/noop";

const CONTROLS_HIDE_DELAY_MS = 4000;
const CONTROLS_MIN_VISIBLE_MS = 500;

export function useTvControlsVisibility(holdVisible: boolean) {
	const [visible, setVisible] = useState(true);
	const [revealedAt, setRevealedAt] = useState(() => Date.now());
	const reveal = useCallback(() => {
		setVisible(true);
		setRevealedAt(Date.now());
	}, []);
	const hide = useCallback(() => {
		setVisible(false);
	}, []);
	useEffect(() => {
		if (!visible || holdVisible) return noop;
		const remainingMs = CONTROLS_HIDE_DELAY_MS - (Date.now() - revealedAt);
		const timer = setTimeout(
			() => {
				setVisible(false);
			},
			Math.max(CONTROLS_MIN_VISIBLE_MS, remainingMs),
		);
		return () => {
			clearTimeout(timer);
		};
	}, [visible, holdVisible, revealedAt]);
	return { visible, reveal, hide };
}
