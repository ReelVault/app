import { useEffect } from "react";
import { sessionController } from "@/client/runtime";
import { ensureNotificationSettingsLoaded, useDeviceNotificationSettings } from "@/features/notifications/device/settings";
import { useSessionStore } from "@/features/session/session-store";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { attachPushRegistrar, createPushRegistrar, type PushRegistrationPorts, type PushTarget } from "./push-registrar";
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
	const registrar = createPushRegistrar(ports);
	const detachRegistrar = attachPushRegistrar(registrar);
	const stopFollowing = followPushTargets(registrar, targetSource);
	const unsubscribeTokens = ports.subscribeToTokenChanges(() => detach(registrar.refresh()));
	return () => {
		stopFollowing();
		unsubscribeTokens();
		detachRegistrar();
	};
}

async function loadExpoPushPorts(): Promise<PushRegistrationPorts> {
	const { createExpoPushPorts } = await import("./expo-push-ports");
	return createExpoPushPorts();
}

async function startWhenReady(signal: AbortSignal): Promise<() => void> {
	await ensureNotificationSettingsLoaded();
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
