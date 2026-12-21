import { addEventListener } from "@react-native-community/netinfo";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

import { flushMutationOutbox, subscribeMutationOutboxReconnect } from "@/common/api/outbox-runtime";
import { netInfoOnline } from "@/common/features/session/netinfo-online";
import { subscribeOutboxFlushOnSessionReady } from "@/common/features/session/session-outbox-flush";
import { useSessionStore } from "@/common/features/session/session-store";
import { detach } from "@/common/lib/detach";

export function useAppRevalidation(): void {
	useEffect(() => {
		const unsubscribeOutbox = subscribeMutationOutboxReconnect();
		const unsubscribeSessionReady = subscribeOutboxFlushOnSessionReady();
		const appState = AppState.addEventListener("change", (state) => {
			const isActive = state === "active";
			focusManager.setFocused(isActive);
			if (isActive) {
				detach(useSessionStore.getState().refresh());
				detach(flushMutationOutbox());
			}
		});
		const netInfo = addEventListener((state) => {
			const online = netInfoOnline(state);
			onlineManager.setOnline(online);
			useSessionStore.getState().setNetInfoOnline(online);
		});
		return () => {
			appState.remove();
			netInfo();
			unsubscribeOutbox();
			unsubscribeSessionReady();
		};
	}, []);
}
