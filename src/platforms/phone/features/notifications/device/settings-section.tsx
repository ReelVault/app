import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { t } from "@/common/i18n/messages";
import { openNotificationSettingsAsync } from "@/common/lib/android-settings";
import { detach } from "@/common/lib/detach";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { SettingsSection, SwitchRow } from "@/platforms/phone/ui/settings-controls";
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

export function NotificationSettingsSection(): ReactNode {
	const settings = useDeviceNotificationSettings();
	const [permission, setPermission] = useState<NotificationPermissionStatus | undefined>();
	const hydrated = useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
	const isAndroid = Platform.OS === "android";

	useEffect(() => {
		detach(
			(async () => {
				setPermission(await loadPermissionStatus());
			})(),
		);
		const subscription = AppState.addEventListener("change", (state) => {
			if (state !== "active") return;
			detach(
				(async () => {
					setPermission(await loadPermissionStatus());
				})(),
			);
		});
		return () => subscription.remove();
	}, []);

	const refreshPermission = async (): Promise<void> => {
		setPermission(await loadPermissionStatus());
	};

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
						onChange={(next) => detach(enable("library", next))}
					/>
					<SwitchRow
						label={t().settingsNotificationsSystem()}
						value={settings.system}
						onChange={(next) => detach(enable("system", next))}
					/>
					<SwitchRow
						label={t().settingsNotificationsSecurity()}
						value={settings.security}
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
