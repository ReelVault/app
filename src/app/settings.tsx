import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { Avatar } from "@/components/ui/avatar";
import { PageBody } from "@/components/ui/page-body";
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { OptionsRow, SettingsSection, StepperRow, SwitchRow } from "@/components/ui/settings-controls";
import { Stack } from "@/components/ui/stack";
import { showToast } from "@/components/ui/toast-store";
import { NotificationSettingsSection } from "@/features/notifications/device/settings-section";
import { getCapabilityReport } from "@/features/player/native-decoders";
import { useSessionStore } from "@/features/session/session-store";
import { useProfilePreferences, useUpdatePreferences } from "@/features/settings/hooks";
import {
	audioModeOptions,
	bitrateOptions,
	hdrOptions,
	languageOptions,
	MAX_AGE_DAYS,
	type MaxAgeOption,
	maxAgeOptionFor,
	nextUpOptions,
	subtitleBackgroundOptions,
	subtitleColorOptions,
	subtitlePositionOptions,
	subtitleSizeOptions,
} from "@/features/settings/settings-options";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { fetchBlob } from "@/lib/http";
import type { ThemePreference } from "@/lib/theme";
import { spacing } from "@/lib/theme";
import { themeStore } from "@/lib/theme-store";

const styles = StyleSheet.create({
	profileInfo: {
		flex: 1,
	},
	links: {
		gap: spacing.md,
	},
});

function NextUpMaxAgeRow(): ReactNode {
	const queryClient = useQueryClient();
	const rulesQuery = useQuery({
		queryKey: ["next-up-rules"],
		queryFn: () => reelvault.me.getNextUpRules(),
	});
	const mutation = useMutation({
		mutationFn: (option: MaxAgeOption) => reelvault.me.setNextUpMaxAgeDays(MAX_AGE_DAYS[option]),
		onSuccess: () => detach(queryClient.invalidateQueries({ queryKey: ["next-up-rules"] })),
		onError: () => showToast(t().errorGeneric(), "error"),
	});
	if (rulesQuery.data === undefined) return null;
	return (
		<OptionsRow
			label={t().nextUpMaxAgeLabel()}
			value={maxAgeOptionFor(rulesQuery.data.maxAgeDays)}
			options={nextUpOptions}
			onChange={(next) => mutation.mutate(next)}
		/>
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

function ShareCapabilitiesButton(): ReactNode {
	return (
		<AppButton
			label={t().shareCapabilitiesAction()}
			variant="ghost"
			onPress={() => detach(Share.share({ title: "ReelVault playback capabilities", message: getCapabilityReport() }))}
		/>
	);
}

export default function SettingsScreen() {
	const router = useRouter();
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const logout = useSessionStore((state) => state.logout);
	const { data: preferences } = useProfilePreferences();
	const update = useUpdatePreferences();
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

	const pickAvatar = async (): Promise<void> => {
		if (!activeProfile) return;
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
	};

	return (
		<Screen scroll>
			<AppBar title={t().settingsTitle()} onBack={() => router.back()} />
			<PageBody>
				{update.isError ? <AppText variant="error">{t().settingsSaveFailed()}</AppText> : null}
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
							<NextUpMaxAgeRow />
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
								options={languageOptions}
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
								options={languageOptions}
								onChange={(next) => update.mutate({ subtitleLanguage: next === "" ? null : next })}
							/>
							<OptionsRow
								label={t().prefsTheme()}
								value={preferences.theme}
								options={themeOptions}
								onChange={(next) => {
									themeStore.getState().setPreference(next);
									update.mutate({ theme: next });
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
								options={bitrateOptions}
								onChange={(next) => update.mutate({ maxStreamingBitrateKbps: Number(next) })}
							/>
						</SettingsSection>
					</>
				) : null}
				<NotificationSettingsSection />
				<View style={styles.links}>
					<AppText variant="caption">{serverUrl ? t().serverLabel(serverUrl) : null}</AppText>
					<AppButton label={t().sessionExpiredServers()} variant="ghost" onPress={() => router.push("/servers")} />
					<AppButton label={t().settingsSecurity()} variant="ghost" onPress={() => router.push("/security")} />
					<AppButton label={t().settingsHistory()} variant="ghost" onPress={() => router.push("/history")} />
					<AppButton label={t().switchProfileButton()} variant="ghost" onPress={() => router.push("/auth/profiles")} />
					<AppButton label={t().logoutButton()} variant="danger" onPress={() => detach(logout())} />
				</View>
			</PageBody>
		</Screen>
	);
}
