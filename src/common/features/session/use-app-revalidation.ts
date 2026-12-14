import { addEventListener } from "@react-native-community/netinfo";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { netInfoOnline } from "@/common/features/session/netinfo-online";
import { useSessionStore } from "@/common/features/session/session-store";
import { detach } from "@/common/lib/detach";

export function useAppRevalidation(): void {
	useEffect(() => {
		const appState = AppState.addEventListener("change", (state) => {
			const isActive = state === "active";
			focusManager.setFocused(isActive);
			if (isActive) detach(useSessionStore.getState().refresh());
		});
		const netInfo = addEventListener((state) => {
			const online = netInfoOnline(state);
			onlineManager.setOnline(online);
			useSessionStore.getState().setNetInfoOnline(online);
		});
		return () => {
			appState.remove();
			netInfo();
		};
	}, []);
}
