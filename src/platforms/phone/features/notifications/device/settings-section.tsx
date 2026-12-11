import { type ReactNode, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { t } from "@/common/i18n/messages";
import { openNotificationSettingsAsync } from "@/common/lib/android-settings";
import { detach } from "@/common/lib/detach";
import { AppText } from "@/common/ui/app-text";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { SettingsSection, SwitchRow } from "@/platforms/phone/ui/settings-controls";
import { getNotificationPermissionStatus, type NotificationPermissionStatus, requestNotificationPermission } from "./notifications";
import { type DeviceNotificationSettingKey, useDeviceNotificationSettings } from "./settings";

export function NotificationSettingsSection(): ReactNode {
	const settings = useDeviceNotificationSettings();
	const [permission, setPermission] = useState<NotificationPermissionStatus>("undetermined");
	const isAndroid = Platform.OS === "android";
	const disabled = permission !== "granted";

	useEffect(() => {
		detach(
			(async () => {
				setPermission(await getNotificationPermissionStatus());
			})(),
		);
		const subscription = AppState.addEventListener("change", (state) => {
			if (state !== "active") return;
			detach(
				(async () => {
					setPermission(await getNotificationPermissionStatus());
				})(),
			);
		});
		return () => subscription.remove();
	}, []);

	const refreshPermission = async (): Promise<void> => {
		setPermission(await getNotificationPermissionStatus());
	};

	const enable = async (key: DeviceNotificationSettingKey, next: boolean): Promise<void> => {
		if (!next) {
			settings.setSetting(key, false);
			return;
		}
		const granted = await requestNotificationPermission();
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
			{permission !== "granted" ? (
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
			{isAndroid ? (
				<SwitchRow
					label={t().settingsNotificationsUpdates()}
					value={settings.updates}
					disabled={disabled}
					onChange={(next) => detach(enable("updates", next))}
				/>
			) : null}
			<SwitchRow
				label={t().settingsNotificationsLibrary()}
				value={settings.library}
				disabled={disabled}
				onChange={(next) => detach(enable("library", next))}
			/>
			<SwitchRow
				label={t().settingsNotificationsSystem()}
				value={settings.system}
				disabled={disabled}
				onChange={(next) => detach(enable("system", next))}
			/>
			<SwitchRow
				label={t().settingsNotificationsSecurity()}
				value={settings.security}
				disabled={disabled}
				onChange={(next) => detach(enable("security", next))}
			/>
			{isAndroid ? (
				<SwitchRow
					label={t().settingsNotificationsBackground()}
					value={settings.backgroundChecks}
					disabled={disabled}
					onChange={(next) => detach(enable("backgroundChecks", next))}
				/>
			) : null}
		</SettingsSection>
	);
}
