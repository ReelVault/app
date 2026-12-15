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
import { useLogoutConfirm } from "@/common/features/session/use-logout-confirm";
import { optionSettingsFor, stepperSettingsFor, switchSettingsFor } from "@/common/features/settings/settings-descriptor";
import { maxAgeValueFor, nextUpOptionsFor } from "@/common/features/settings/settings-options";
import { useSettingsScreen } from "@/common/features/settings/use-settings-screen";
import { t } from "@/common/i18n/messages";
import { serverHost } from "@/common/lib/server-url";
import { type StepperBounds, stepStepperValue } from "@/common/lib/stepper";
import { tvBleed, tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";

type Preferences = NonNullable<ReturnType<typeof useSettingsScreen>["preferences"]>;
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
	const {
		user,
		activeProfile,
		serverUrl,
		preferences,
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
	const [category, setCategory] = useState<CategoryKey>("playback");
	const [picker, setPicker] = useState<PickerState | undefined>();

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
				changeNextUpMaxAge,
			),
			...(nextUpStale
				? [
						<View key="next-up-stale" style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
							<TvText variant="caption" color={tvColors.danger}>
								{t().errorGeneric()}
							</TvText>
							<TvButton label={t().retryButton()} onPress={retryNextUp} />
						</View>,
					]
				: []),
		];
	} else if (nextUpQuery.isError) {
		nextUpRows = [
			<View key="next-up-error" style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
				<TvText variant="caption" color={tvColors.danger}>
					{t().errorGeneric()}
				</TvText>
				<TvButton label={t().retryButton()} onPress={retryNextUp} />
			</View>,
		];
	}

	const descriptorOptionRows = (section: "subtitles" | "languages" | "video", prefs: Preferences): ReactNode[] =>
		optionSettingsFor(section).map((row) =>
			optionRow(row.label(), row.value(prefs), row.options(prefs), (next) => applyPreference(row.delta(next))),
		);

	const preferenceRows = (key: Exclude<CategoryKey, "account">, prefs: Preferences): ReactNode[] => {
		switch (key) {
			case "playback":
				return [
					...switchSettingsFor("playback").map((row) =>
						switchRow(row.label(), row.value(prefs), (next) => applyPreference(row.delta(next))),
					),
					...stepperSettingsFor("playback").map((row) =>
						stepperRow(row.label(), row.value(prefs), { min: row.min, max: row.max, step: row.step }, row.format, (next) =>
							applyPreference(row.delta(next)),
						),
					),
					...nextUpRows,
				];
			case "profile":
				return switchSettingsFor("profile").map((row) =>
					switchRow(row.label(), row.value(prefs), (next) => applyPreference(row.delta(next))),
				);
			case "subtitles":
				return [
					...switchSettingsFor("subtitles").map((row) =>
						switchRow(row.label(), row.value(prefs), (next) => applyPreference(row.delta(next))),
					),
					...descriptorOptionRows("subtitles", prefs),
				];
			case "languages":
				return descriptorOptionRows("languages", prefs);
			case "video":
				return descriptorOptionRows("video", prefs);
			default:
				return [];
		}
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
		<TvListRow key="logout" icon={LogOut} label={t().logoutButton()} destructive onPress={logoutConfirm.request} />,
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
					<TvButton label={t().retryButton()} onPress={retryPreferences} />
				</View>
			);
		}
		if (preferences === undefined) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		return (
			<>
				{preferencesStale ? (
					<View style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
						<TvText variant="caption" color={tvColors.danger}>
							{t().errorGeneric()}
						</TvText>
						<TvButton label={t().retryButton()} onPress={retryPreferences} />
					</View>
				) : null}
				{preferenceRows(category, preferences)}
			</>
		);
	};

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
							logoutConfirm.cancel();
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
			{logoutConfirm.visible ? (
				<TvConfirmDialog
					title={t().logoutConfirmTitle()}
					message={t().logoutConfirmMessage()}
					confirmLabel={t().logoutButton()}
					cancelLabel={t().confirmCancel()}
					onConfirm={logoutConfirm.confirm}
					onCancel={logoutConfirm.cancel}
				/>
			) : null}
		</View>
	);
}
