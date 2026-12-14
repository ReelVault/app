/**
 * Native notification side effects live on the touch surface; shared code reaches
 * them through this bridge so `common` never imports a platform module.
 */
export interface DeviceNotificationBridge {
	releasePushRegistration: (activeServerId: string | undefined) => Promise<void>;
	restorePushRegistration: () => Promise<void>;
	handleServerNotification: (data: unknown) => Promise<void>;
	notifyUpdateReady: (version: string) => Promise<boolean>;
}

const noopBridge: DeviceNotificationBridge = {
	releasePushRegistration: () => Promise.resolve(),
	restorePushRegistration: () => Promise.resolve(),
	handleServerNotification: () => Promise.resolve(),
	notifyUpdateReady: () => Promise.resolve(false),
};

let bridge: DeviceNotificationBridge = noopBridge;

export function registerDeviceNotificationBridge(next: Partial<DeviceNotificationBridge>): void {
	bridge = { ...bridge, ...next };
}

export function deviceNotificationBridge(): DeviceNotificationBridge {
	return bridge;
}
