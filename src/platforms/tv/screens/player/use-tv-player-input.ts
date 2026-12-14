import { useEffect, useRef } from "react";
import { BackHandler, DeviceEventEmitter } from "react-native";

const HARDWARE_KEY_EVENT = "onHWKeyEvent";
const KEY_ACTION_DOWN = 0;
const KEY_ACTION_UP = 1;

interface HardwareKeyEvent {
	eventType?: string;
	eventKeyAction?: number;
}

/** `onKey` runs for each key-down, repeats of a held key included; `onRelease` when a key goes up. */
export function useTvRemoteKeys(onKey: (eventType: string) => void, onRelease?: () => void): void {
	const handlerRef = useRef(onKey);
	const releaseRef = useRef(onRelease);
	useEffect(() => {
		handlerRef.current = onKey;
		releaseRef.current = onRelease;
	}, [onKey, onRelease]);
	useEffect(() => {
		const subscription = DeviceEventEmitter.addListener(HARDWARE_KEY_EVENT, (event: HardwareKeyEvent) => {
			if (event.eventKeyAction === KEY_ACTION_UP) releaseRef.current?.();
			if (event.eventKeyAction !== KEY_ACTION_DOWN || event.eventType === undefined) return;
			handlerRef.current(event.eventType);
		});
		return () => {
			subscription.remove();
		};
	}, []);
}

export function useTvBackPress(onBack: () => boolean, enabled = true): void {
	const handlerRef = useRef(onBack);
	const enabledRef = useRef(enabled);
	useEffect(() => {
		handlerRef.current = onBack;
		enabledRef.current = enabled;
	}, [onBack, enabled]);
	useEffect(() => {
		const subscription = BackHandler.addEventListener("hardwareBackPress", () => (enabledRef.current ? handlerRef.current() : false));
		return () => {
			subscription.remove();
		};
	}, []);
}
