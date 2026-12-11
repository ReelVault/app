import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

function subscribe(callback: () => void): () => void {
	return onlineManager.subscribe(callback);
}

function isOnline(): boolean {
	return onlineManager.isOnline();
}

export function useOnline(): boolean {
	return useSyncExternalStore(subscribe, isOnline, isOnline);
}
