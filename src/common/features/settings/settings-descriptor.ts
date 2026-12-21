import { ProfilePreferencesSchema, type UpdateProfilePreferences } from "@reelvault/sdk/common";

import {
	audioModeOptions,
	bitrateOptionsFor,
	hdrOptions,
	languageOptionsFor,
	subtitleBackgroundOptions,
	subtitleColorOptions,
	subtitlePositionOptions,
	subtitleSizeOptions,
} from "@/common/features/settings/settings-options";
import { t } from "@/common/i18n/messages";

/**
 * Rows shared by the phone and TV settings screens, described once and rendered
 * per platform. Switch, stepper and option rows are descriptor-driven; only
 * the controls differ (phone cycles options on tap, TV opens a picker), and
 * the value transforms (audio/subtitle language "" <-> null, max bitrate
 * string <-> number) live here once. Theme stays phone-only in its screen
 * (TV is dark-only), as do the
 * next-up max age (separate query), the phone-only export/share,
 * notifications and avatar rows and the TV/phone account link rows.
 */

export type SettingsSectionKey = "playback" | "subtitles" | "profile" | "languages" | "video";

type SwitchPreferenceKey =
	| "autoplay"
	| "autoSkipIntro"
	| "autoSkipCredits"
	| "autoSkipRecap"
	| "subtitlesEnabled"
	| "forcedSubtitlesOnly"
	| "autoForcedSubtitles"
	| "preferHearingImpaired";

type StepperPreferenceKey = "continueWatchingMinutes" | "resumeRewindSeconds";

type BooleanPreferences = Record<SwitchPreferenceKey, boolean>;
type NumberPreferences = Record<StepperPreferenceKey, number>;

type OptionPreferenceKey =
	| "subtitleSize"
	| "subtitlePosition"
	| "subtitleColor"
	| "subtitleBackground"
	| "audioLanguage"
	| "audioLanguageMode"
	| "subtitleLanguage"
	| "hdrMode"
	| "maxStreamingBitrateKbps";

/** The option-backed fields of the profile preferences, as the descriptors read them. */
interface OptionPreferences {
	subtitleSize: string;
	subtitlePosition: string;
	subtitleColor: string;
	subtitleBackground: string;
	audioLanguage: string | null;
	audioLanguageMode: string;
	subtitleLanguage: string | null;
	hdrMode: string;
	maxStreamingBitrateKbps: number;
}

export interface OptionSettingDescriptor {
	key: OptionPreferenceKey;
	section: SettingsSectionKey;
	kind: "option";
	label: () => string;
	value: (preferences: OptionPreferences) => string;
	options: (preferences: OptionPreferences) => ReadonlyArray<{ value: string; label: string }>;
	delta: (next: string) => UpdateProfilePreferences;
}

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

const SWITCH_SETTINGS: readonly SwitchSettingDescriptor[] = [
	switchSetting("autoplay", "playback", () => t().prefsAutoplay()),
	switchSetting("autoSkipIntro", "playback", () => t().prefsSkipIntro()),
	switchSetting("autoSkipCredits", "playback", () => t().prefsSkipCredits()),
	switchSetting("autoSkipRecap", "playback", () => t().prefsSkipRecap()),
	switchSetting("subtitlesEnabled", "subtitles", () => t().prefsSubtitlesEnabled()),
	switchSetting("forcedSubtitlesOnly", "subtitles", () => t().prefsForcedOnly()),
	switchSetting("autoForcedSubtitles", "subtitles", () => t().prefsAutoForced()),
	switchSetting("preferHearingImpaired", "subtitles", () => t().prefsHearingImpaired()),
];

const STEPPER_SETTINGS: readonly StepperSettingDescriptor[] = [
	stepperSetting(
		"continueWatchingMinutes",
		"playback",
		() => t().prefsContinueWatching(),
		{
			min: ProfilePreferencesSchema.properties.continueWatchingMinutes.minimum ?? 0,
			max: ProfilePreferencesSchema.properties.continueWatchingMinutes.maximum ?? 240,
			step: 1,
		},
		(v) => `${v} min`,
	),
	stepperSetting(
		"resumeRewindSeconds",
		"playback",
		() => t().prefsResumeRewind(),
		{
			min: ProfilePreferencesSchema.properties.resumeRewindSeconds.minimum ?? 0,
			max: ProfilePreferencesSchema.properties.resumeRewindSeconds.maximum ?? 30,
			step: 5,
		},
		(v) => `${v} s`,
	),
];

function optionSetting(
	key: OptionPreferenceKey,
	section: SettingsSectionKey,
	label: () => string,
	value: (preferences: OptionPreferences) => string,
	options: (preferences: OptionPreferences) => ReadonlyArray<{ value: string; label: string }>,
	delta: (next: string) => UpdateProfilePreferences,
): OptionSettingDescriptor {
	return { key, section, kind: "option", label, value, options, delta };
}

/**
 * An enum-backed option row. The controls only ever hand back one of the
 * listed option values, so the delta is built from the matched option; a
 * value outside the list builds no delta instead of an invalid enum.
 */
function enumOptionSetting<V extends string>(
	key: OptionPreferenceKey,
	section: SettingsSectionKey,
	label: () => string,
	value: (preferences: OptionPreferences) => string,
	options: ReadonlyArray<{ value: V; label: string }>,
	delta: (next: V) => UpdateProfilePreferences,
): OptionSettingDescriptor {
	return {
		key,
		section,
		kind: "option",
		label,
		value,
		options: () => options,
		delta: (next) => {
			const option = options.find((candidate) => candidate.value === next);
			return option === undefined ? {} : delta(option.value);
		},
	};
}

const OPTION_SETTINGS: readonly OptionSettingDescriptor[] = [
	enumOptionSetting(
		"subtitleSize",
		"subtitles",
		() => t().prefsSubtitleSize(),
		(preferences) => preferences.subtitleSize,
		subtitleSizeOptions,
		(next) => ({ subtitleSize: next }),
	),
	enumOptionSetting(
		"subtitlePosition",
		"subtitles",
		() => t().prefsSubtitlePosition(),
		(preferences) => preferences.subtitlePosition,
		subtitlePositionOptions,
		(next) => ({ subtitlePosition: next }),
	),
	enumOptionSetting(
		"subtitleColor",
		"subtitles",
		() => t().prefsSubtitleColor(),
		(preferences) => preferences.subtitleColor,
		subtitleColorOptions,
		(next) => ({ subtitleColor: next }),
	),
	enumOptionSetting(
		"subtitleBackground",
		"subtitles",
		() => t().prefsSubtitleBackground(),
		(preferences) => preferences.subtitleBackground,
		subtitleBackgroundOptions,
		(next) => ({ subtitleBackground: next }),
	),
	optionSetting(
		"audioLanguage",
		"languages",
		() => t().prefsAudioLanguage(),
		(preferences) => preferences.audioLanguage ?? "",
		(preferences) => languageOptionsFor(preferences.audioLanguage ?? ""),
		(next) => ({ audioLanguage: next === "" ? null : next }),
	),
	enumOptionSetting(
		"audioLanguageMode",
		"languages",
		() => t().audioLanguageMode(),
		(preferences) => preferences.audioLanguageMode,
		audioModeOptions,
		(next) => ({ audioLanguageMode: next }),
	),
	optionSetting(
		"subtitleLanguage",
		"languages",
		() => t().prefsSubtitleLanguage(),
		(preferences) => preferences.subtitleLanguage ?? "",
		(preferences) => languageOptionsFor(preferences.subtitleLanguage ?? ""),
		(next) => ({ subtitleLanguage: next === "" ? null : next }),
	),
	enumOptionSetting(
		"hdrMode",
		"video",
		() => t().prefsHdrMode(),
		(preferences) => preferences.hdrMode,
		hdrOptions,
		(next) => ({ hdrMode: next }),
	),
	optionSetting(
		"maxStreamingBitrateKbps",
		"video",
		() => t().prefsMaxBitrate(),
		(preferences) => String(preferences.maxStreamingBitrateKbps),
		(preferences) => bitrateOptionsFor(String(preferences.maxStreamingBitrateKbps)),
		(next) => ({ maxStreamingBitrateKbps: Number(next) }),
	),
];

export function optionSettingsFor(section: SettingsSectionKey): readonly OptionSettingDescriptor[] {
	return OPTION_SETTINGS.filter((row) => row.section === section);
}

export function switchSettingsFor(section: SettingsSectionKey): readonly SwitchSettingDescriptor[] {
	return SWITCH_SETTINGS.filter((row) => row.section === section);
}

export function stepperSettingsFor(section: SettingsSectionKey): readonly StepperSettingDescriptor[] {
	return STEPPER_SETTINGS.filter((row) => row.section === section);
}
