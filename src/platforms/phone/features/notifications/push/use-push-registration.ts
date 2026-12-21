import { useEffect } from "react";
import { AppState } from "react-native";

import { sessionController } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { ensureNotificationSettingsLoaded, useDeviceNotificationSettings } from "@/platforms/phone/features/notifications/device/settings";

import { attachPushRegistrar, createPushRegistrar, type PushRegistrationPorts, type PushTarget } from "./push-registrar";
import { ensurePushStatusLoaded, usePushStatusStore } from "./push-status-store";
import { followPushTargets, type PushTargetSource } from "./push-target-follower";

function currentTarget(): PushTarget | undefined {
	const { status, activeProfile } = useSessionStore.getState();
	const server = sessionController.activeServer();
	if (status !== "ready" || server === undefined || activeProfile === undefined) return undefined;
	const settings = useDeviceNotificationSettings.getState();
	return {
		serverId: server.id,
		profileId: activeProfile.id,
		wanted: settings.library || settings.system || settings.security,
	};
}

const targetSource: PushTargetSource = {
	current: currentTarget,
	subscribe: (listener) => {
		const unsubscribeSession = useSessionStore.subscribe(listener);
		const unsubscribeSettings = useDeviceNotificationSettings.subscribe(listener);
		return () => {
			unsubscribeSession();
			unsubscribeSettings();
		};
	},
};

function startPushRegistration(ports: PushRegistrationPorts): () => void {
	const registrar = createPushRegistrar({
		...ports,
		publishStatus: (status) => usePushStatusStore.getState().setStatus(status),
	});
	const detachRegistrar = attachPushRegistrar(registrar);
	const stopFollowing = followPushTargets(registrar, targetSource);
	const unsubscribeTokens = ports.subscribeToTokenChanges(() => detach(registrar.refresh()));
	// Foregrounding is the retry trigger a long-lived process otherwise lacks: a registration the
	// server quietly refused, or a token fetch that came back empty, is retried then (the registrar
	// itself throttles quiet refusals, so this cannot hammer the server).
	const unsubscribeAppState = AppState.addEventListener("change", (state) => {
		if (state === "active") detach(registrar.refresh());
	});
	return () => {
		stopFollowing();
		unsubscribeTokens();
		unsubscribeAppState.remove();
		detachRegistrar();
	};
}

async function loadExpoPushPorts(): Promise<PushRegistrationPorts> {
	const { createExpoPushPorts } = await import("./expo-push-ports");
	return createExpoPushPorts();
}

async function startWhenReady(signal: AbortSignal): Promise<() => void> {
	await ensureNotificationSettingsLoaded();
	await ensurePushStatusLoaded();
	const ports = await loadExpoPushPorts();
	if (signal.aborted) return noop;
	return startPushRegistration(ports);
}

export function usePushRegistration(): void {
	useEffect(() => {
		const controller = new AbortController();
		let stop: () => void = noop;
		const start = async (): Promise<void> => {
			stop = await startWhenReady(controller.signal);
		};
		detach(start());
		return () => {
			controller.abort();
			stop();
		};
	}, []);
}
