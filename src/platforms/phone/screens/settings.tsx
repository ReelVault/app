import { useMutation, useQueryClient } from "@tanstack/react-query";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { getCapabilityReport } from "@/common/features/player/native-decoders";
import { useSessionStore } from "@/common/features/session/session-store";
import { useLogoutConfirm } from "@/common/features/session/use-logout-confirm";
import { useNextUpRules, useProfilePreferences, useUpdatePreferences } from "@/common/features/settings/hooks";
import {
	audioModeOptions,
	bitrateOptionsFor,
	hdrOptions,
	languageOptionsFor,
	maxAgeDaysForValue,
	maxAgeValueFor,
	nextUpOptionsFor,
	subtitleBackgroundOptions,
	subtitleColorOptions,
	subtitlePositionOptions,
	subtitleSizeOptions,
} from "@/common/features/settings/settings-options";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { withBusy } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";
import { fetchBlob } from "@/common/lib/http";
import { shareExternal } from "@/common/lib/open-external";
import { staleErrorVisible } from "@/common/lib/stale-error";
import type { ThemePreference } from "@/common/lib/theme";
import { spacing } from "@/common/lib/theme";
import { themeStore } from "@/common/lib/theme-store";
import { showToast } from "@/common/lib/toast-store";
import { AppText } from "@/common/ui/app-text";
import { Row } from "@/common/ui/row";
import { Stack } from "@/common/ui/stack";
import { NotificationSettingsSection } from "@/platforms/phone/features/notifications/device/settings-section";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { PageBody } from "@/platforms/phone/ui/page-body";
import { Screen } from "@/platforms/phone/ui/screen";
import { OptionsRow, SettingsSection, StepperRow, SwitchRow } from "@/platforms/phone/ui/settings-controls";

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
	onRetry,
	onChange,
}: {
	maxAgeDays: number | null | undefined;
	loadFailed: boolean;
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
			{staleErrorVisible({ queryFailed: loadFailed, hasData: true }) ? (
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
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const logoutConfirm = useLogoutConfirm();
	const {
		data: preferences,
		isPending: preferencesPending,
		isError: preferencesFailed,
		refetch: refetchPreferences,
	} = useProfilePreferences();
	const update = useUpdatePreferences();
	const queryClient = useQueryClient();
	const nextUpQuery = useNextUpRules();
	const nextUpMutation = useMutation({
		mutationFn: (value: string) => reelvault.me.setNextUpMaxAgeDays(maxAgeDaysForValue(value)),
		onSuccess: () => detach(queryClient.invalidateQueries({ queryKey: queryKeys.nextUpRules })),
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	const [uploadingAvatar, setUploadingAvatar] = useState(false);
	const preferencesTheme = preferences?.theme;
	useEffect(() => {
		if (preferencesTheme !== undefined) themeStore.getState().setPreference(preferencesTheme);
	}, [preferencesTheme]);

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
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetchPreferences())} />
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
				{update.isError ? <AppText variant="error">{t().settingsSaveFailed()}</AppText> : null}
				{staleErrorVisible({ queryFailed: preferencesFailed, hasData: preferences !== undefined }) ? (
					<Stack gap="sm">
						<AppText variant="error">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetchPreferences())} />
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
							<SwitchRow label={t().prefsAutoplay()} value={preferences.autoplay} onChange={(next) => update.mutate({ autoplay: next })} />
							<SwitchRow
								label={t().prefsSkipIntro()}
								value={preferences.autoSkipIntro}
								onChange={(next) => update.mutate({ autoSkipIntro: next })}
							/>
							<SwitchRow
								label={t().prefsSkipCredits()}
								value={preferences.autoSkipCredits}
								onChange={(next) => update.mutate({ autoSkipCredits: next })}
							/>
							<SwitchRow
								label={t().prefsSkipRecap()}
								value={preferences.autoSkipRecap}
								onChange={(next) => update.mutate({ autoSkipRecap: next })}
							/>
							<StepperRow
								label={t().prefsContinueWatching()}
								value={preferences.continueWatchingMinutes}
								min={0}
								max={240}
								step={1}
								format={(value) => `${value} min`}
								onChange={(next) => update.mutate({ continueWatchingMinutes: next })}
							/>
							<StepperRow
								label={t().prefsResumeRewind()}
								value={preferences.resumeRewindSeconds}
								min={0}
								max={30}
								step={5}
								format={(value) => `${value} s`}
								onChange={(next) => update.mutate({ resumeRewindSeconds: next })}
							/>
							<NextUpMaxAgeRow
								maxAgeDays={nextUpQuery.data?.maxAgeDays}
								loadFailed={nextUpQuery.isError}
								onRetry={() => detach(nextUpQuery.refetch())}
								onChange={(option) => nextUpMutation.mutate(option)}
							/>
						</SettingsSection>
						<SettingsSection title={t().settingsDataSection()}>
							<ExportHistoryButton />
							<ShareCapabilitiesButton />
						</SettingsSection>
						<SettingsSection title={t().settingsProfileSection()}>
							<SwitchRow
								label={t().prefsWatchlistAutoRemove()}
								value={preferences.watchlistAutoRemoveWatched}
								onChange={(next) => update.mutate({ watchlistAutoRemoveWatched: next })}
							/>
							<SwitchRow
								label={t().prefsHideRating()}
								value={preferences.hideRatingOverlay}
								onChange={(next) => update.mutate({ hideRatingOverlay: next })}
							/>
						</SettingsSection>
						<SettingsSection title={t().settingsSubtitlesSection()}>
							<SwitchRow
								label={t().prefsSubtitlesEnabled()}
								value={preferences.subtitlesEnabled}
								onChange={(next) => update.mutate({ subtitlesEnabled: next })}
							/>
							<SwitchRow
								label={t().prefsForcedOnly()}
								value={preferences.forcedSubtitlesOnly}
								onChange={(next) => update.mutate({ forcedSubtitlesOnly: next })}
							/>
							<SwitchRow
								label={t().prefsAutoForced()}
								value={preferences.autoForcedSubtitles}
								onChange={(next) => update.mutate({ autoForcedSubtitles: next })}
							/>
							<SwitchRow
								label={t().prefsHearingImpaired()}
								value={preferences.preferHearingImpaired}
								onChange={(next) => update.mutate({ preferHearingImpaired: next })}
							/>
							<OptionsRow
								label={t().prefsSubtitleSize()}
								value={preferences.subtitleSize}
								options={subtitleSizeOptions}
								onChange={(next) => update.mutate({ subtitleSize: next })}
							/>
							<OptionsRow
								label={t().prefsSubtitlePosition()}
								value={preferences.subtitlePosition}
								options={subtitlePositionOptions}
								onChange={(next) => update.mutate({ subtitlePosition: next })}
							/>
							<OptionsRow
								label={t().prefsSubtitleColor()}
								value={preferences.subtitleColor}
								options={subtitleColorOptions}
								onChange={(next) => update.mutate({ subtitleColor: next })}
							/>
							<OptionsRow
								label={t().prefsSubtitleBackground()}
								value={preferences.subtitleBackground}
								options={subtitleBackgroundOptions}
								onChange={(next) => update.mutate({ subtitleBackground: next })}
							/>
						</SettingsSection>
						<SettingsSection title={t().settingsLanguageSection()}>
							<OptionsRow
								label={t().prefsAudioLanguage()}
								value={preferences.audioLanguage ?? ""}
								options={languageOptionsFor(preferences.audioLanguage ?? "")}
								onChange={(next) => update.mutate({ audioLanguage: next === "" ? null : next })}
							/>
							<OptionsRow
								label={t().audioLanguageMode()}
								value={preferences.audioLanguageMode}
								options={audioModeOptions}
								onChange={(next) => update.mutate({ audioLanguageMode: next })}
							/>
							<OptionsRow
								label={t().prefsSubtitleLanguage()}
								value={preferences.subtitleLanguage ?? ""}
								options={languageOptionsFor(preferences.subtitleLanguage ?? "")}
								onChange={(next) => update.mutate({ subtitleLanguage: next === "" ? null : next })}
							/>
							<OptionsRow
								label={t().prefsTheme()}
								value={preferences.theme}
								options={themeOptions}
								onChange={(next) => {
									const previous = preferences.theme;
									themeStore.getState().setPreference(next);
									update.mutate(
										{ theme: next },
										{
											onError: () => themeStore.getState().setPreference(previous),
										},
									);
								}}
							/>
						</SettingsSection>
						<SettingsSection title={t().settingsVideoSection()}>
							<OptionsRow
								label={t().prefsHdrMode()}
								value={preferences.hdrMode}
								options={hdrOptions}
								onChange={(next) => update.mutate({ hdrMode: next })}
							/>
							<OptionsRow
								label={t().prefsMaxBitrate()}
								value={String(preferences.maxStreamingBitrateKbps)}
								options={bitrateOptionsFor(String(preferences.maxStreamingBitrateKbps))}
								onChange={(next) => update.mutate({ maxStreamingBitrateKbps: Number(next) })}
							/>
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
