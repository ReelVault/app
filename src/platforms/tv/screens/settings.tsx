import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import History from "lucide-react-native/icons/history";
import LogOut from "lucide-react-native/icons/log-out";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import Server from "lucide-react-native/icons/server";
import Shield from "lucide-react-native/icons/shield";
import Users from "lucide-react-native/icons/users";
import { type ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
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
import { detach } from "@/common/lib/detach";
import { serverHost } from "@/common/lib/server-url";
import { type StepperBounds, stepStepperValue } from "@/common/lib/stepper";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvBleed, tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

type Preferences = NonNullable<ReturnType<typeof useProfilePreferences>["data"]>;
type CategoryKey = "playback" | "profile" | "subtitles" | "languages" | "video" | "account";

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

const SIDEBAR_WIDTH = 300;

function switchRow(label: string, value: boolean, onToggle: (next: boolean) => void): ReactNode {
	return <TvListRow key={label} label={label} toggle={value} onPress={() => onToggle(!value)} />;
}

const STEPPER_BUTTON_SIZE = 44;
const STEPPER_VALUE_WIDTH = 72;

function stepperIconColor(focused: boolean, disabled: boolean): string {
	if (focused) return tvColors.focusText;
	return disabled ? tvColors.textSecondary : tvColors.textPrimary;
}

function StepperButton({
	label,
	icon: Icon,
	disabled,
	onPress,
}: {
	label: string;
	icon: typeof Minus;
	disabled: boolean;
	onPress: () => void;
}): ReactNode {
	return (
		<TvFocusable ring={false} scale={1} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled }} onPress={onPress}>
			{({ focused }) => (
				<View
					style={{
						width: STEPPER_BUTTON_SIZE,
						height: STEPPER_BUTTON_SIZE,
						borderRadius: STEPPER_BUTTON_SIZE / 2,
						alignItems: "center",
						justifyContent: "center",
						backgroundColor: focused ? tvColors.focusFill : tvColors.surfaceElevated,
					}}
				>
					<Icon size={22} color={stepperIconColor(focused, disabled)} />
				</View>
			)}
		</TvFocusable>
	);
}

function stepperRow(
	label: string,
	value: number,
	bounds: StepperBounds,
	format: (value: number) => string,
	onChange: (next: number) => void,
): ReactNode {
	return (
		<View
			key={label}
			style={{
				flexDirection: "row",
				alignItems: "center",
				gap: 16,
				minHeight: 56,
				paddingHorizontal: 20,
				borderRadius: tvMetrics.radius,
				backgroundColor: tvColors.surface,
			}}
		>
			<TvText variant="label" style={{ flex: 1 }}>
				{label}
			</TvText>
			<StepperButton
				label={`− ${label}`}
				icon={Minus}
				disabled={value <= bounds.min}
				onPress={() => onChange(stepStepperValue(value, bounds, -1))}
			/>
			<TvText variant="label" color={tvColors.textSecondary} style={{ width: STEPPER_VALUE_WIDTH, textAlign: "center" }}>
				{format(value)}
			</TvText>
			<StepperButton
				label={`+ ${label}`}
				icon={Plus}
				disabled={value >= bounds.max}
				onPress={() => onChange(stepStepperValue(value, bounds, 1))}
			/>
		</View>
	);
}

export default function TvSettingsScreen() {
	const router = useRouter();
	const queryClient = useQueryClient();
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const logout = useSessionStore((state) => state.logout);
	const { data: preferences, isError: preferencesFailed, refetch: refetchPreferences } = useProfilePreferences();
	const update = useUpdatePreferences();
	const nextUpQuery = useNextUpRules();
	const nextUpMutation = useMutation({
		mutationFn: (value: string) => reelvault.me.setNextUpMaxAgeDays(maxAgeDaysForValue(value)),
		onSuccess: () => detach(queryClient.invalidateQueries({ queryKey: queryKeys.nextUpRules })),
	});
	const [category, setCategory] = useState<CategoryKey>("playback");
	const [picker, setPicker] = useState<PickerState | undefined>();
	const [confirmLogout, setConfirmLogout] = useState(false);

	// Section order mirrors phone settings (Playback, Data, Profile, Subtitles, Language, Video, Notifications, Account); TV renders only the sections it has.
	// Phone-only and intentionally absent here: theme (TV is dark-only), Data export/share (relies on the OS share sheet), notification-permission controls (no push-permission UI on TV), and avatar change (phone photo-library picker).
	const categories: ReadonlyArray<{ key: CategoryKey; label: string }> = [
		{ key: "playback", label: t().settingsPlaybackSection() },
		{ key: "profile", label: t().settingsProfileSection() },
		{ key: "subtitles", label: t().settingsSubtitlesSection() },
		{ key: "languages", label: t().settingsLanguageSection() },
		{ key: "video", label: t().settingsVideoSection() },
		{ key: "account", label: t().profileSectionAccount() },
	];
	const categoryLabel = categories.find((entry) => entry.key === category)?.label ?? "";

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

	let nextUpRows: ReactNode[] = [];
	if (nextUpQuery.data !== undefined) {
		nextUpRows = [
			optionRow(
				t().nextUpMaxAgeLabel(),
				maxAgeValueFor(nextUpQuery.data.maxAgeDays),
				nextUpOptionsFor(nextUpQuery.data.maxAgeDays),
				(next) => nextUpMutation.mutate(next),
			),
		];
	} else if (nextUpQuery.isError) {
		nextUpRows = [
			<View key="next-up-error" style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
				<TvText variant="caption" color={tvColors.danger}>
					{t().errorGeneric()}
				</TvText>
				<TvButton label={t().retryButton()} onPress={() => detach(nextUpQuery.refetch())} />
			</View>,
		];
	}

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
					...nextUpRows,
				];
			case "profile":
				return [
					switchRow(t().prefsWatchlistAutoRemove(), prefs.watchlistAutoRemoveWatched, (next) =>
						update.mutate({ watchlistAutoRemoveWatched: next }),
					),
					switchRow(t().prefsHideRating(), prefs.hideRatingOverlay, (next) => update.mutate({ hideRatingOverlay: next })),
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
					optionRow(t().prefsAudioLanguage(), prefs.audioLanguage ?? "", languageOptionsFor(prefs.audioLanguage ?? ""), (next) =>
						update.mutate({ audioLanguage: next === "" ? null : next }),
					),
					optionRow(t().audioLanguageMode(), prefs.audioLanguageMode, audioModeOptions, (next) =>
						update.mutate({ audioLanguageMode: next }),
					),
					optionRow(t().prefsSubtitleLanguage(), prefs.subtitleLanguage ?? "", languageOptionsFor(prefs.subtitleLanguage ?? ""), (next) =>
						update.mutate({ subtitleLanguage: next === "" ? null : next }),
					),
				];
			case "video":
				return [
					optionRow(t().prefsHdrMode(), prefs.hdrMode, hdrOptions, (next) => update.mutate({ hdrMode: next })),
					optionRow(
						t().prefsMaxBitrate(),
						String(prefs.maxStreamingBitrateKbps),
						bitrateOptionsFor(String(prefs.maxStreamingBitrateKbps)),
						(next) => update.mutate({ maxStreamingBitrateKbps: Number(next) }),
					),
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
			value={serverHost(serverUrl)}
			onPress={() => router.push("/servers")}
		/>,
		<TvListRow key="security" icon={Shield} label={t().settingsSecurity()} onPress={() => router.push("/security")} />,
		<TvListRow key="history" icon={History} label={t().settingsHistory()} onPress={() => router.push("/history")} />,
		<TvListRow key="switch" icon={Users} label={t().switchProfileButton()} onPress={() => router.push("/auth/profiles")} />,
		<TvListRow key="logout" icon={LogOut} label={t().logoutButton()} destructive onPress={() => setConfirmLogout(true)} />,
	];

	const renderCategoryBody = (): ReactNode => {
		if (category === "account") {
			return (
				<>
					<TvText variant="caption">{user?.email ?? activeProfile?.name ?? ""}</TvText>
					{accountRows()}
				</>
			);
		}
		if (preferences === undefined && preferencesFailed) {
			return (
				<View style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
					<TvText variant="caption" color={tvColors.danger}>
						{t().errorGeneric()}
					</TvText>
					<TvButton label={t().retryButton()} onPress={() => detach(refetchPreferences())} />
				</View>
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
				paddingLeft: tvMetrics.contentX,
				paddingRight: tvMetrics.safeX,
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
			<ScrollView style={[{ flex: 1 }, tvBleed.outer]} contentContainerStyle={[tvBleed.inner, { gap: 10, paddingBottom: 24 }]}>
				{picker !== undefined ? (
					<>
						<TvText variant="heading">{picker.title}</TvText>
						{picker.rows.map((row) => (
							<TvAutoFocus key={row.key} active={row.selected}>
								<TvListRow label={row.label} icon={row.selected ? Check : undefined} selected={row.selected} onPress={row.onSelect} />
							</TvAutoFocus>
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
			{confirmLogout ? (
				<TvConfirmDialog
					title={t().logoutConfirmTitle()}
					message={t().logoutConfirmMessage()}
					confirmLabel={t().logoutButton()}
					cancelLabel={t().confirmCancel()}
					onConfirm={() => detach(performLogout())}
					onCancel={() => setConfirmLogout(false)}
				/>
			) : null}
		</View>
	);
}
