import type { UpdateProfilePreferences } from "@reelvault/sdk/common";
import { t } from "@/common/i18n/messages";

/**
 * Rows shared by the phone and TV settings screens, described once and rendered
 * per platform. Switch and stepper rows are descriptor-driven; the option rows
 * below stay hand-written in each screen because their controls differ
 * (phone cycles on tap, TV opens a picker) and several need a value transform:
 * subtitle size/position/color/background, audio/subtitle language ("" <-> null),
 * audio language mode, HDR mode, max bitrate (string <-> number), theme (phone
 * only, also drives themeStore), next-up max age (separate query), plus the
 * phone-only export/share, notifications and avatar rows and the TV/phone
 * account link rows.
 */

export type SettingsSectionKey = "playback" | "subtitles" | "profile";

export type SwitchPreferenceKey =
	| "autoplay"
	| "autoSkipIntro"
	| "autoSkipCredits"
	| "autoSkipRecap"
	| "subtitlesEnabled"
	| "forcedSubtitlesOnly"
	| "autoForcedSubtitles"
	| "preferHearingImpaired"
	| "watchlistAutoRemoveWatched"
	| "hideRatingOverlay";

export type StepperPreferenceKey = "continueWatchingMinutes" | "resumeRewindSeconds";

export type SettingsRowKey = SwitchPreferenceKey | StepperPreferenceKey;

type BooleanPreferences = Record<SwitchPreferenceKey, boolean>;
type NumberPreferences = Record<StepperPreferenceKey, number>;

export interface SwitchSettingDescriptor {
	key: SwitchPreferenceKey;
	section: SettingsSectionKey;
	kind: "switch";
	label: () => string;
	value: (preferences: BooleanPreferences) => boolean;
	delta: (next: boolean) => UpdateProfilePreferences;
}

export interface StepperSettingDescriptor {
	key: StepperPreferenceKey;
	section: SettingsSectionKey;
	kind: "stepper";
	label: () => string;
	value: (preferences: NumberPreferences) => number;
	delta: (next: number) => UpdateProfilePreferences;
	min: number;
	max: number;
	step: number;
	format: (value: number) => string;
}

function switchSetting(key: SwitchPreferenceKey, section: SettingsSectionKey, label: () => string): SwitchSettingDescriptor {
	return {
		key,
		section,
		kind: "switch",
		label,
		value: (preferences) => preferences[key],
		delta: (next) => {
			const delta: UpdateProfilePreferences = { [key]: next };
			return delta;
		},
	};
}

function stepperSetting(
	key: StepperPreferenceKey,
	section: SettingsSectionKey,
	label: () => string,
	bounds: { min: number; max: number; step: number },
	format: (value: number) => string,
): StepperSettingDescriptor {
	return {
		key,
		section,
		kind: "stepper",
		label,
		value: (preferences) => preferences[key],
		delta: (next) => {
			const delta: UpdateProfilePreferences = { [key]: next };
			return delta;
		},
		...bounds,
		format,
	};
}

export const SWITCH_SETTINGS: readonly SwitchSettingDescriptor[] = [
	switchSetting("autoplay", "playback", () => t().prefsAutoplay()),
	switchSetting("autoSkipIntro", "playback", () => t().prefsSkipIntro()),
	switchSetting("autoSkipCredits", "playback", () => t().prefsSkipCredits()),
	switchSetting("autoSkipRecap", "playback", () => t().prefsSkipRecap()),
	switchSetting("subtitlesEnabled", "subtitles", () => t().prefsSubtitlesEnabled()),
	switchSetting("forcedSubtitlesOnly", "subtitles", () => t().prefsForcedOnly()),
	switchSetting("autoForcedSubtitles", "subtitles", () => t().prefsAutoForced()),
	switchSetting("preferHearingImpaired", "subtitles", () => t().prefsHearingImpaired()),
	switchSetting("watchlistAutoRemoveWatched", "profile", () => t().prefsWatchlistAutoRemove()),
	switchSetting("hideRatingOverlay", "profile", () => t().prefsHideRating()),
];

export const STEPPER_SETTINGS: readonly StepperSettingDescriptor[] = [
	stepperSetting(
		"continueWatchingMinutes",
		"playback",
		() => t().prefsContinueWatching(),
		{ min: 0, max: 240, step: 1 },
		(v) => `${v} min`,
	),
	stepperSetting(
		"resumeRewindSeconds",
		"playback",
		() => t().prefsResumeRewind(),
		{ min: 0, max: 30, step: 5 },
		(v) => `${v} s`,
	),
];

export function switchSettingsFor(section: SettingsSectionKey): readonly SwitchSettingDescriptor[] {
	return SWITCH_SETTINGS.filter((row) => row.section === section);
}

export function stepperSettingsFor(section: SettingsSectionKey): readonly StepperSettingDescriptor[] {
	return STEPPER_SETTINGS.filter((row) => row.section === section);
}

export const SETTINGS_ROW_KEYS: readonly SettingsRowKey[] = [
	...SWITCH_SETTINGS.map((row) => row.key),
	...STEPPER_SETTINGS.map((row) => row.key),
];
