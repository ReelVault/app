import { useMutation } from "@tanstack/react-query";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { reelvault } from "@/common/api/runtime";
import { getCapabilityReport } from "@/common/features/player/native-decoders";
import { useSessionStore } from "@/common/features/session/session-store";
import { useLogoutConfirm } from "@/common/features/session/use-logout-confirm";
import { optionSettingsFor, stepperSettingsFor, switchSettingsFor } from "@/common/features/settings/settings-descriptor";
import { maxAgeValueFor, nextUpOptionsFor } from "@/common/features/settings/settings-options";
import { useSettingsScreen } from "@/common/features/settings/use-settings-screen";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { withBusy } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";
import { fetchBlob } from "@/common/lib/http";
import { shareExternal } from "@/common/lib/open-external";
import type { ThemePreference } from "@/common/lib/theme";
import { showToast } from "@/common/lib/toast-store";
import { NotificationSettingsSection } from "@/platforms/phone/features/notifications/device/settings-section";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { PageBody } from "@/platforms/phone/ui/page-body";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { OptionsRow, SettingsSection, StepperRow, SwitchRow } from "@/platforms/phone/ui/settings-controls";
import { Stack } from "@/platforms/phone/ui/stack";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	profileInfo: {
		flex: 1,
	},
	links: {
		gap: spacing.md,
	},
	nextUpError: {
		paddingHorizontal: spacing.lg,
		paddingVertical: spacing.md,
	},
});

function NextUpMaxAgeRow({
	maxAgeDays,
	loadFailed,
	stale,
	onRetry,
	onChange,
}: {
	maxAgeDays: number | null | undefined;
	loadFailed: boolean;
	stale: boolean;
	onRetry: () => void;
	onChange: (value: string) => void;
}): ReactNode {
	if (maxAgeDays === undefined) {
		if (!loadFailed) return null;
		return (
			<Stack gap="sm" style={styles.nextUpError}>
				<AppText variant="error">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="ghost" onPress={onRetry} />
			</Stack>
		);
	}
	return (
		<>
			<OptionsRow
				label={t().nextUpMaxAgeLabel()}
				value={maxAgeValueFor(maxAgeDays)}
				options={nextUpOptionsFor(maxAgeDays)}
				onChange={onChange}
			/>
			{stale ? (
				<Stack gap="sm" style={styles.nextUpError}>
					<AppText variant="error">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={onRetry} />
				</Stack>
			) : null}
		</>
	);
}

function ExportHistoryButton(): ReactNode {
	const exportMutation = useMutation({
		mutationFn: async () => {
			const result = await reelvault.me.exportHistory({ format: "json" });
			const text = new TextDecoder().decode(result.data);
			await Share.share({ title: result.filename, message: text });
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	return (
		<AppButton
			label={t().exportHistoryAction()}
			variant="ghost"
			loading={exportMutation.isPending}
			onPress={() => exportMutation.mutate()}
		/>
	);
}

async function shareCapabilities(): Promise<void> {
	try {
		await shareExternal({ title: "ReelVault playback capabilities", message: await getCapabilityReport() });
	} catch {
		showToast(t().errorGeneric(), "error");
	}
}

function ShareCapabilitiesButton(): ReactNode {
	return <AppButton label={t().shareCapabilitiesAction()} variant="ghost" onPress={() => detach(shareCapabilities())} />;
}

export default function SettingsScreen() {
	const router = useRouter();
	const {
		user,
		activeProfile,
		serverUrl,
		preferences,
		preferencesPending,
		preferencesFailed,
		retryPreferences,
		preferencesStale,
		applyPreference,
		saveFailed,
		nextUpQuery,
		nextUpStale,
		retryNextUp,
		changeNextUpMaxAge,
	} = useSettingsScreen();
	const logoutConfirm = useLogoutConfirm();
	const [uploadingAvatar, setUploadingAvatar] = useState(false);

	const themeOptions: ReadonlyArray<{ value: ThemePreference; label: string }> = [
		{ value: "system", label: t().themeSystem() },
		{ value: "light", label: t().themeLight() },
		{ value: "dark", label: t().themeDark() },
	];

	let preferencesFallback: ReactNode = null;
	if (preferencesFailed) {
		preferencesFallback = (
			<Stack gap="sm">
				<AppText variant="error">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="ghost" onPress={retryPreferences} />
			</Stack>
		);
	} else if (preferencesPending) {
		preferencesFallback = <AppText variant="body">{t().loadingGeneric()}</AppText>;
	}

	const pickAvatar = async (): Promise<void> => {
		if (!activeProfile) return;
		try {
			const result = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: false });
			const asset = result.assets?.[0];
			if (result.canceled || !asset) return;
			await withBusy(setUploadingAvatar, async () => {
				try {
					const blob = await fetchBlob(asset.uri);
					await reelvault.profiles.uploadAvatar(activeProfile.id, blob);
					await useSessionStore.getState().refresh();
					showToast(t().profileUpdated(), "success");
				} catch {
					showToast(t().errorGeneric(), "error");
				}
			});
		} catch {
			showToast(t().errorGeneric(), "error");
		}
	};

	return (
		<Screen scroll>
			<AppBar title={t().settingsTitle()} onBack={() => router.back()} />
			<PageBody>
				{saveFailed ? <AppText variant="error">{t().settingsSaveFailed()}</AppText> : null}
				{preferencesStale ? (
					<Stack gap="sm">
						<AppText variant="error">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={retryPreferences} />
					</Stack>
				) : null}
				<Row gap="lg" align="center">
					<Avatar uri={resolveAssetUrl(serverUrl, activeProfile?.avatarUrl)} name={activeProfile?.name ?? "?"} size={72} />
					<Stack gap="sm" style={styles.profileInfo}>
						<AppText variant="subtitle">{activeProfile?.name ?? "—"}</AppText>
						<AppText variant="caption">{user?.email ?? ""}</AppText>
						<AppButton label={t().changeAvatarButton()} variant="ghost" loading={uploadingAvatar} onPress={() => detach(pickAvatar())} />
					</Stack>
				</Row>
				{preferences ? (
					<>
						<SettingsSection title={t().settingsPlaybackSection()}>
							{switchSettingsFor("playback").map((row) => (
								<SwitchRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
							{stepperSettingsFor("playback").map((row) => (
								<StepperRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									min={row.min}
									max={row.max}
									step={row.step}
									format={row.format}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
							<NextUpMaxAgeRow
								maxAgeDays={nextUpQuery.data?.maxAgeDays}
								loadFailed={nextUpQuery.isError}
								stale={nextUpStale}
								onRetry={retryNextUp}
								onChange={changeNextUpMaxAge}
							/>
						</SettingsSection>
						<SettingsSection title={t().settingsDataSection()}>
							<ExportHistoryButton />
							<ShareCapabilitiesButton />
						</SettingsSection>
						<SettingsSection title={t().settingsProfileSection()}>
							{switchSettingsFor("profile").map((row) => (
								<SwitchRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
						</SettingsSection>
						<SettingsSection title={t().settingsSubtitlesSection()}>
							{switchSettingsFor("subtitles").map((row) => (
								<SwitchRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
							{optionSettingsFor("subtitles").map((row) => (
								<OptionsRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									options={row.options(preferences)}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
						</SettingsSection>
						<SettingsSection title={t().settingsLanguageSection()}>
							{optionSettingsFor("languages").map((row) => (
								<OptionsRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									options={row.options(preferences)}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
							<OptionsRow
								label={t().prefsTheme()}
								value={preferences.theme}
								options={themeOptions}
								onChange={(next) => applyPreference({ theme: next })}
							/>
						</SettingsSection>
						<SettingsSection title={t().settingsVideoSection()}>
							{optionSettingsFor("video").map((row) => (
								<OptionsRow
									key={row.key}
									label={row.label()}
									value={row.value(preferences)}
									options={row.options(preferences)}
									onChange={(next) => applyPreference(row.delta(next))}
								/>
							))}
						</SettingsSection>
					</>
				) : (
					preferencesFallback
				)}
				<NotificationSettingsSection />
				<View style={styles.links}>
					<AppText variant="caption">{serverUrl ? t().serverLabel(serverUrl) : null}</AppText>
					<AppButton label={t().sessionExpiredServers()} variant="ghost" onPress={() => router.push("/servers")} />
					<AppButton label={t().settingsSecurity()} variant="ghost" onPress={() => router.push("/security")} />
					<AppButton label={t().settingsHistory()} variant="ghost" onPress={() => router.push("/history")} />
					<AppButton label={t().switchProfileButton()} variant="ghost" onPress={() => router.push("/auth/profiles")} />
					<AppButton label={t().logoutButton()} variant="danger" loading={logoutConfirm.loggingOut} onPress={logoutConfirm.request} />
				</View>
			</PageBody>
			<ConfirmDialog
				visible={logoutConfirm.visible}
				title={t().logoutConfirmTitle()}
				message={t().logoutConfirmMessage()}
				confirmLabel={t().logoutButton()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={logoutConfirm.loggingOut}
				onConfirm={logoutConfirm.confirm}
				onCancel={logoutConfirm.cancel}
			/>
		</Screen>
	);
}
