import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { openNotificationSettingsAsync } from "@/common/lib/android-settings";
import { detach } from "@/common/lib/detach";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { SettingsBlock, SettingsSection, SwitchRow } from "@/platforms/phone/ui/settings-controls";

import { retryPushRegistration } from "../push/push-registrar";
import type { PushStatus } from "../push/push-status";
import { pushStatusText, scopePushStatus } from "../push/push-status";
import { usePushStatusStore } from "../push/push-status-store";
import { createLatestRead } from "./latest-read";
import { getNotificationPermissionStatus, type NotificationPermissionStatus, requestNotificationPermission } from "./notifications";
import { type DeviceNotificationSettingKey, useDeviceNotificationSettings } from "./settings";

async function loadPermissionStatus(): Promise<NotificationPermissionStatus> {
	try {
		return await getNotificationPermissionStatus();
	} catch {
		return "denied";
	}
}

function subscribeHydration(onStoreChange: () => void): () => void {
	return useDeviceNotificationSettings.persist.onFinishHydration(onStoreChange);
}

function isHydrated(): boolean {
	return useDeviceNotificationSettings.persist.hasHydrated();
}

interface PushStatusRowProps {
	status: PushStatus;
	wanted: boolean;
	onRetry: () => void;
	activeServerId: string | undefined;
	activeProfileId: string | undefined;
}

function PushStatusRow({ status, wanted, onRetry, activeServerId, activeProfileId }: PushStatusRowProps): ReactNode {
	if (!wanted) return null;
	const scopedStatus = scopePushStatus(status, { serverId: activeServerId, profileId: activeProfileId });
	const displayedStatus: PushStatus = scopedStatus.kind === "idle" ? { kind: "registering" } : scopedStatus;
	const statusText = pushStatusText(displayedStatus, t());
	if (statusText === undefined) return null;
	return (
		<SettingsBlock>
			<AppText variant="label">{t().settingsPushStatusLabel()}</AppText>
			<AppText variant={statusText.canRetry ? "error" : "caption"}>{statusText.message}</AppText>
			{statusText.canRetry ? <AppButton label={t().settingsPushRetry()} variant="tonal" onPress={onRetry} /> : null}
		</SettingsBlock>
	);
}

export function NotificationSettingsSection(): ReactNode {
	const settings = useDeviceNotificationSettings();
	const pushStatus = usePushStatusStore((state) => state.status);
	const activeServerId = useSessionStore((state) => state.serverId);
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const [permission, setPermission] = useState<NotificationPermissionStatus | undefined>();
	const [permissionReads] = useState(() => createLatestRead(loadPermissionStatus, setPermission));
	const hydrated = useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
	const isAndroid = Platform.OS === "android";

	useEffect(() => {
		detach(permissionReads.run());
		const subscription = AppState.addEventListener("change", (state) => {
			if (state !== "active") return;
			detach(permissionReads.run());
		});
		return () => {
			subscription.remove();
			permissionReads.cancel();
		};
	}, [permissionReads]);

	const refreshPermission = (): Promise<void> => permissionReads.run();

	const enable = async (key: DeviceNotificationSettingKey, next: boolean): Promise<void> => {
		if (!next) {
			settings.setSetting(key, false);
			return;
		}
		let granted = false;
		try {
			granted = await requestNotificationPermission();
		} catch {
			granted = false;
		}
		await refreshPermission();
		if (granted) settings.setSetting(key, true);
	};

	const request = (): void => {
		detach(
			(async () => {
				await requestNotificationPermission();
				await refreshPermission();
			})(),
		);
	};

	const wantedPush = settings.library || settings.system || settings.security;
	const registering = pushStatus.kind === "registering";

	const retryRegistration = (): void => {
		detach(
			(async () => {
				await retryPushRegistration();
				await refreshPermission();
			})(),
		);
	};

	return (
		<SettingsSection title={t().settingsNotificationsSection()}>
			{permission !== undefined && permission !== "granted" ? (
				<AppText variant="caption">
					{permission === "denied" ? t().settingsNotificationsBlocked() : t().settingsNotificationsEnableHint()}
				</AppText>
			) : null}
			{permission === "denied" ? (
				<AppButton
					label={t().settingsNotificationsOpenSettings()}
					variant="tonal"
					onPress={() => detach(openNotificationSettingsAsync())}
				/>
			) : null}
			{permission === "undetermined" ? <AppButton label={t().settingsNotificationsEnable()} onPress={request} /> : null}
			{hydrated ? (
				<PushStatusRow
					status={pushStatus}
					wanted={wantedPush}
					onRetry={retryRegistration}
					activeServerId={activeServerId}
					activeProfileId={activeProfileId}
				/>
			) : null}
			{hydrated ? (
				<>
					{isAndroid ? (
						<SwitchRow
							label={t().settingsNotificationsUpdates()}
							value={settings.updates}
							onChange={(next) => detach(enable("updates", next))}
						/>
					) : null}
					<SwitchRow
						label={t().settingsNotificationsLibrary()}
						value={settings.library}
						disabled={registering}
						onChange={(next) => detach(enable("library", next))}
					/>
					<SwitchRow
						label={t().settingsNotificationsSystem()}
						value={settings.system}
						disabled={registering}
						onChange={(next) => detach(enable("system", next))}
					/>
					<SwitchRow
						label={t().settingsNotificationsSecurity()}
						value={settings.security}
						disabled={registering}
						onChange={(next) => detach(enable("security", next))}
					/>
					{isAndroid ? (
						<SwitchRow
							label={t().settingsNotificationsBackground()}
							value={settings.backgroundChecks}
							onChange={(next) => detach(enable("backgroundChecks", next))}
						/>
					) : null}
				</>
			) : null}
		</SettingsSection>
	);
}
