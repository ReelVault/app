import { useEffect, useRef } from "react";
import { BackHandler, DeviceEventEmitter } from "react-native";

const HARDWARE_KEY_EVENT = "onHWKeyEvent";
const KEY_ACTION_DOWN = 0;

interface HardwareKeyEvent {
	eventType?: string;
	eventKeyAction?: number;
}

export function useTvRemoteKeys(onKey: (eventType: string) => void): void {
	const handlerRef = useRef(onKey);
	useEffect(() => {
		handlerRef.current = onKey;
	}, [onKey]);
	useEffect(() => {
		const subscription = DeviceEventEmitter.addListener(HARDWARE_KEY_EVENT, (event: HardwareKeyEvent) => {
			if (event.eventKeyAction !== KEY_ACTION_DOWN || event.eventType === undefined) return;
			handlerRef.current(event.eventType);
		});
		return () => {
			subscription.remove();
		};
	}, []);
}

export function useTvBackPress(onBack: () => boolean): void {
	const handlerRef = useRef(onBack);
	useEffect(() => {
		handlerRef.current = onBack;
	}, [onBack]);
	useEffect(() => {
		const subscription = BackHandler.addEventListener("hardwareBackPress", () => handlerRef.current());
		return () => {
			subscription.remove();
		};
	}, []);
}
