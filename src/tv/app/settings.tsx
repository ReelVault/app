import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import History from "lucide-react-native/icons/history";
import LogOut from "lucide-react-native/icons/log-out";
import Server from "lucide-react-native/icons/server";
import Shield from "lucide-react-native/icons/shield";
import Users from "lucide-react-native/icons/users";
import { type ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { useSessionStore } from "@/features/session/session-store";
import { useProfilePreferences, useUpdatePreferences } from "@/features/settings/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvListRow } from "@/tv/ui/tv-list-row";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

type Preferences = NonNullable<ReturnType<typeof useProfilePreferences>["data"]>;
type CategoryKey = "playback" | "subtitles" | "languages" | "video" | "profile" | "account";
type MaxAgeOption = "all" | "7" | "30" | "90" | "365";

interface Option<T extends string> {
	value: T;
	label: string;
}

interface PickerRow {
	key: string;
	label: string;
	selected: boolean;
	onSelect: () => void;
}

interface PickerState {
	title: string;
	rows: PickerRow[];
}

const MAX_AGE_DAYS: Record<MaxAgeOption, number | null> = { all: null, "7": 7, "30": 30, "90": 90, "365": 365 };
const MAX_AGE_OPTIONS: readonly MaxAgeOption[] = ["all", "7", "30", "90", "365"];
const SIDEBAR_WIDTH = 300;
const NEXT_UP_RULES_KEY = ["next-up-rules"];

function maxAgeOptionFor(days: number | null): MaxAgeOption {
	return MAX_AGE_OPTIONS.find((key) => MAX_AGE_DAYS[key] === days) ?? "all";
}

function switchRow(label: string, value: boolean, onToggle: (next: boolean) => void): ReactNode {
	return <TvListRow key={label} label={label} toggle={value} onPress={() => onToggle(!value)} />;
}

function stepperRow(
	label: string,
	value: number,
	bounds: { min: number; max: number; step: number },
	format: (value: number) => string,
	onChange: (next: number) => void,
): ReactNode {
	const next = value + bounds.step > bounds.max ? bounds.min : value + bounds.step;
	return <TvListRow key={label} label={label} value={format(value)} onPress={() => onChange(next)} />;
}

export default function TvSettingsScreen() {
	const router = useRouter();
	const queryClient = useQueryClient();
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const logout = useSessionStore((state) => state.logout);
	const { data: preferences } = useProfilePreferences();
	const update = useUpdatePreferences();
	const nextUpQuery = useQuery({
		queryKey: NEXT_UP_RULES_KEY,
		queryFn: () => reelvault.me.getNextUpRules(),
	});
	const nextUpMutation = useMutation({
		mutationFn: (option: MaxAgeOption) => reelvault.me.setNextUpMaxAgeDays(MAX_AGE_DAYS[option]),
		onSuccess: () => detach(queryClient.invalidateQueries({ queryKey: NEXT_UP_RULES_KEY })),
	});
	const [category, setCategory] = useState<CategoryKey>("playback");
	const [picker, setPicker] = useState<PickerState | undefined>();
	const [confirmLogout, setConfirmLogout] = useState(false);

	const categories: ReadonlyArray<{ key: CategoryKey; label: string }> = [
		{ key: "playback", label: t().settingsPlaybackSection() },
		{ key: "subtitles", label: t().settingsSubtitlesSection() },
		{ key: "languages", label: t().settingsLanguageSection() },
		{ key: "video", label: t().settingsVideoSection() },
		{ key: "profile", label: t().settingsProfileSection() },
		{ key: "account", label: t().profileSectionAccount() },
	];
	const categoryLabel = categories.find((entry) => entry.key === category)?.label ?? "";

	const subtitleSizeOptions: ReadonlyArray<Option<Preferences["subtitleSize"]>> = [
		{ value: "small", label: t().subtitleSizeSmall() },
		{ value: "normal", label: t().subtitleSizeNormal() },
		{ value: "large", label: t().subtitleSizeLarge() },
		{ value: "extra-large", label: t().subtitleSizeExtraLarge() },
	];
	const subtitlePositionOptions: ReadonlyArray<Option<Preferences["subtitlePosition"]>> = [
		{ value: "bottom", label: t().subtitlePositionBottom() },
		{ value: "middle", label: t().subtitlePositionMiddle() },
		{ value: "top", label: t().subtitlePositionTop() },
	];
	const subtitleColorOptions: ReadonlyArray<Option<Preferences["subtitleColor"]>> = [
		{ value: "white", label: t().subtitleColorWhite() },
		{ value: "yellow", label: t().subtitleColorYellow() },
		{ value: "cyan", label: t().subtitleColorCyan() },
		{ value: "green", label: t().subtitleColorGreen() },
	];
	const subtitleBackgroundOptions: ReadonlyArray<Option<Preferences["subtitleBackground"]>> = [
		{ value: "none", label: t().subtitleBackgroundNone() },
		{ value: "semi", label: t().subtitleBackgroundSemi() },
		{ value: "solid", label: t().subtitleBackgroundSolid() },
	];
	const languageOptions: ReadonlyArray<Option<string>> = [
		{ value: "", label: t().languageServerDefault() },
		{ value: "pl", label: "Polski" },
		{ value: "en", label: "English" },
		{ value: "de", label: "Deutsch" },
		{ value: "fr", label: "Français" },
		{ value: "es", label: "Español" },
		{ value: "it", label: "Italiano" },
		{ value: "ru", label: "Русский" },
		{ value: "uk", label: "Українська" },
		{ value: "cs", label: "Čeština" },
	];
	const audioModeOptions: ReadonlyArray<Option<Preferences["audioLanguageMode"]>> = [
		{ value: "pinned", label: t().audioModePinned() },
		{ value: "profile", label: t().audioModeProfile() },
		{ value: "original", label: t().audioModeOriginal() },
	];
	const hdrOptions: ReadonlyArray<Option<Preferences["hdrMode"]>> = [
		{ value: "auto", label: t().hdrAuto() },
		{ value: "toneMapToSdr", label: t().hdrToneMap() },
	];
	const bitrateOptions: ReadonlyArray<Option<string>> = [
		{ value: "0", label: t().bitrateUnlimited() },
		{ value: "1500", label: t().bitrateMbps("1.5") },
		{ value: "4000", label: t().bitrateMbps("4") },
		{ value: "8000", label: t().bitrateMbps("8") },
		{ value: "20000", label: t().bitrateMbps("20") },
	];
	const nextUpOptions: ReadonlyArray<Option<MaxAgeOption>> = [
		{ value: "all", label: t().nextUpMaxAgeAll() },
		{ value: "7", label: t().nextUpMaxAgeDays(7) },
		{ value: "30", label: t().nextUpMaxAgeDays(30) },
		{ value: "90", label: t().nextUpMaxAgeDays(90) },
		{ value: "365", label: t().nextUpMaxAgeDays(365) },
	];

	const openPicker = <T extends string>(title: string, current: string, options: ReadonlyArray<Option<T>>, onChange: (next: T) => void) => {
		setPicker({
			title,
			rows: options.map((option) => ({
				key: option.value,
				label: option.label,
				selected: option.value === current,
				onSelect: () => {
					setPicker(undefined);
					onChange(option.value);
				},
			})),
		});
	};

	const optionRow = <T extends string>(
		label: string,
		current: T,
		options: ReadonlyArray<Option<T>>,
		onChange: (next: T) => void,
	): ReactNode => (
		<TvListRow
			key={label}
			label={label}
			value={options.find((option) => option.value === current)?.label ?? current}
			onPress={() => openPicker(label, current, options, onChange)}
		/>
	);

	const preferenceRows = (key: Exclude<CategoryKey, "account">, prefs: Preferences): ReactNode[] => {
		switch (key) {
			case "playback":
				return [
					switchRow(t().prefsAutoplay(), prefs.autoplay, (next) => update.mutate({ autoplay: next })),
					switchRow(t().prefsSkipIntro(), prefs.autoSkipIntro, (next) => update.mutate({ autoSkipIntro: next })),
					switchRow(t().prefsSkipCredits(), prefs.autoSkipCredits, (next) => update.mutate({ autoSkipCredits: next })),
					switchRow(t().prefsSkipRecap(), prefs.autoSkipRecap, (next) => update.mutate({ autoSkipRecap: next })),
					stepperRow(
						t().prefsContinueWatching(),
						prefs.continueWatchingMinutes,
						{ min: 0, max: 240, step: 1 },
						(value) => `${value} min`,
						(next) => update.mutate({ continueWatchingMinutes: next }),
					),
					stepperRow(
						t().prefsResumeRewind(),
						prefs.resumeRewindSeconds,
						{ min: 0, max: 30, step: 5 },
						(value) => `${value} s`,
						(next) => update.mutate({ resumeRewindSeconds: next }),
					),
					...(nextUpQuery.data === undefined
						? []
						: [
								optionRow(t().nextUpMaxAgeLabel(), maxAgeOptionFor(nextUpQuery.data.maxAgeDays), nextUpOptions, (next) =>
									nextUpMutation.mutate(next),
								),
							]),
				];
			case "subtitles":
				return [
					switchRow(t().prefsSubtitlesEnabled(), prefs.subtitlesEnabled, (next) => update.mutate({ subtitlesEnabled: next })),
					switchRow(t().prefsForcedOnly(), prefs.forcedSubtitlesOnly, (next) => update.mutate({ forcedSubtitlesOnly: next })),
					switchRow(t().prefsAutoForced(), prefs.autoForcedSubtitles, (next) => update.mutate({ autoForcedSubtitles: next })),
					switchRow(t().prefsHearingImpaired(), prefs.preferHearingImpaired, (next) => update.mutate({ preferHearingImpaired: next })),
					optionRow(t().prefsSubtitleSize(), prefs.subtitleSize, subtitleSizeOptions, (next) => update.mutate({ subtitleSize: next })),
					optionRow(t().prefsSubtitlePosition(), prefs.subtitlePosition, subtitlePositionOptions, (next) =>
						update.mutate({ subtitlePosition: next }),
					),
					optionRow(t().prefsSubtitleColor(), prefs.subtitleColor, subtitleColorOptions, (next) => update.mutate({ subtitleColor: next })),
					optionRow(t().prefsSubtitleBackground(), prefs.subtitleBackground, subtitleBackgroundOptions, (next) =>
						update.mutate({ subtitleBackground: next }),
					),
				];
			case "languages":
				return [
					optionRow(t().prefsAudioLanguage(), prefs.audioLanguage ?? "", languageOptions, (next) =>
						update.mutate({ audioLanguage: next === "" ? null : next }),
					),
					optionRow(t().audioLanguageMode(), prefs.audioLanguageMode, audioModeOptions, (next) =>
						update.mutate({ audioLanguageMode: next }),
					),
					optionRow(t().prefsSubtitleLanguage(), prefs.subtitleLanguage ?? "", languageOptions, (next) =>
						update.mutate({ subtitleLanguage: next === "" ? null : next }),
					),
				];
			case "video":
				return [
					optionRow(t().prefsHdrMode(), prefs.hdrMode, hdrOptions, (next) => update.mutate({ hdrMode: next })),
					optionRow(t().prefsMaxBitrate(), String(prefs.maxStreamingBitrateKbps), bitrateOptions, (next) =>
						update.mutate({ maxStreamingBitrateKbps: Number(next) }),
					),
				];
			case "profile":
				return [
					switchRow(t().prefsWatchlistAutoRemove(), prefs.watchlistAutoRemoveWatched, (next) =>
						update.mutate({ watchlistAutoRemoveWatched: next }),
					),
					switchRow(t().prefsHideRating(), prefs.hideRatingOverlay, (next) => update.mutate({ hideRatingOverlay: next })),
				];
			default:
				return [];
		}
	};

	const performLogout = async (): Promise<void> => {
		await logout();
		setConfirmLogout(false);
	};

	const accountRows = (): ReactNode[] => [
		<TvListRow
			key="servers"
			icon={Server}
			label={t().sessionExpiredServers()}
			value={serverUrl ? new URL(serverUrl).host : "—"}
			onPress={() => router.push("/servers")}
		/>,
		<TvListRow key="security" icon={Shield} label={t().settingsSecurity()} onPress={() => router.push("/security")} />,
		<TvListRow key="history" icon={History} label={t().settingsHistory()} onPress={() => router.push("/history")} />,
		<TvListRow key="switch" icon={Users} label={t().switchProfileButton()} onPress={() => router.push("/auth/profiles")} />,
		<TvListRow key="logout" icon={LogOut} label={t().logoutButton()} destructive onPress={() => setConfirmLogout(true)} />,
	];

	const renderCategoryBody = (): ReactNode => {
		if (category === "account") {
			if (confirmLogout) {
				return (
					<TvConfirmPanel
						title={t().logoutConfirmTitle()}
						message={t().logoutConfirmMessage()}
						confirmLabel={t().logoutButton()}
						cancelLabel={t().confirmCancel()}
						onConfirm={() => detach(performLogout())}
						onCancel={() => setConfirmLogout(false)}
					/>
				);
			}
			return (
				<>
					<TvText variant="caption">{user?.email ?? activeProfile?.name ?? ""}</TvText>
					{accountRows()}
				</>
			);
		}
		if (preferences === undefined) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		return preferenceRows(category, preferences);
	};

	const saveFailed = update.isError || nextUpMutation.isError;

	return (
		<View
			style={{
				flex: 1,
				flexDirection: "row",
				gap: 40,
				paddingTop: tvMetrics.safeTop,
				paddingBottom: tvMetrics.safeBottom,
				paddingHorizontal: tvMetrics.safeX,
				backgroundColor: tvColors.background,
			}}
		>
			<View style={{ width: SIDEBAR_WIDTH, gap: 8 }}>
				<TvText variant="title">{t().settingsTitle()}</TvText>
				{categories.map((entry) => (
					<TvListRow
						key={entry.key}
						label={entry.label}
						selected={entry.key === category}
						onPress={() => {
							setPicker(undefined);
							setConfirmLogout(false);
							setCategory(entry.key);
						}}
					/>
				))}
			</View>
			<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
				{picker !== undefined ? (
					<>
						<TvText variant="heading">{picker.title}</TvText>
						{picker.rows.map((row) => (
							<TvListRow
								key={row.key}
								label={row.label}
								icon={row.selected ? Check : undefined}
								selected={row.selected}
								onPress={row.onSelect}
							/>
						))}
						<View style={{ alignItems: "flex-start" }}>
							<TvButton label={t().confirmCancel()} onPress={() => setPicker(undefined)} />
						</View>
					</>
				) : (
					<>
						<TvText variant="heading">{categoryLabel}</TvText>
						{saveFailed ? (
							<TvText variant="caption" color={tvColors.danger}>
								{t().settingsSaveFailed()}
							</TvText>
						) : null}
						{renderCategoryBody()}
					</>
				)}
			</ScrollView>
		</View>
	);
}
