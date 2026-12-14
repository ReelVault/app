import { t } from "@/common/i18n/messages";

/**
 * Option lists shared by the phone and TV settings screens. The app locale is
 * fixed for the process lifetime, so building them once at module load keeps
 * the translated labels current without rebuilding them per render.
 */

type MaxAgeOption = "all" | "7" | "30" | "90" | "365";

const MAX_AGE_DAYS: Record<MaxAgeOption, number | null> = { all: null, "7": 7, "30": 30, "90": 90, "365": 365 };
const MAX_AGE_OPTIONS: readonly MaxAgeOption[] = ["all", "7", "30", "90", "365"];

export const nextUpOptions = [
	{ value: "all", label: t().nextUpMaxAgeAll() },
	{ value: "7", label: t().nextUpMaxAgeDays(7) },
	{ value: "30", label: t().nextUpMaxAgeDays(30) },
	{ value: "90", label: t().nextUpMaxAgeDays(90) },
	{ value: "365", label: t().nextUpMaxAgeDays(365) },
] as const;

export function maxAgeValueFor(days: number | null): string {
	return days === null ? "all" : String(days);
}

export function maxAgeDaysForValue(value: string): number | null {
	return value === "all" ? null : Number(value);
}

export function nextUpOptionsFor(days: number | null): ReadonlyArray<{ value: string; label: string }> {
	const isPreset = MAX_AGE_OPTIONS.some((key) => MAX_AGE_DAYS[key] === days);
	if (days === null || isPreset) return nextUpOptions;
	return [...nextUpOptions, { value: String(days), label: t().nextUpMaxAgeDays(days) }];
}

export const subtitleSizeOptions = [
	{ value: "small", label: t().subtitleSizeSmall() },
	{ value: "normal", label: t().subtitleSizeNormal() },
	{ value: "large", label: t().subtitleSizeLarge() },
	{ value: "extra-large", label: t().subtitleSizeExtraLarge() },
] as const;

export const subtitlePositionOptions = [
	{ value: "bottom", label: t().subtitlePositionBottom() },
	{ value: "middle", label: t().subtitlePositionMiddle() },
	{ value: "top", label: t().subtitlePositionTop() },
] as const;

export const subtitleColorOptions = [
	{ value: "white", label: t().subtitleColorWhite() },
	{ value: "yellow", label: t().subtitleColorYellow() },
	{ value: "cyan", label: t().subtitleColorCyan() },
	{ value: "green", label: t().subtitleColorGreen() },
] as const;

export const subtitleBackgroundOptions = [
	{ value: "none", label: t().subtitleBackgroundNone() },
	{ value: "semi", label: t().subtitleBackgroundSemi() },
	{ value: "solid", label: t().subtitleBackgroundSolid() },
] as const;

export const languageOptions: ReadonlyArray<{ value: string; label: string }> = [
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

export function languageOptionsFor(current: string): ReadonlyArray<{ value: string; label: string }> {
	if (languageOptions.some((option) => option.value === current)) return languageOptions;
	return [...languageOptions, { value: current, label: current }];
}

export const audioModeOptions = [
	{ value: "pinned", label: t().audioModePinned() },
	{ value: "profile", label: t().audioModeProfile() },
	{ value: "original", label: t().audioModeOriginal() },
] as const;

export const hdrOptions = [
	{ value: "auto", label: t().hdrAuto() },
	{ value: "toneMapToSdr", label: t().hdrToneMap() },
] as const;

export const bitrateOptions: ReadonlyArray<{ value: string; label: string }> = [
	{ value: "0", label: t().bitrateUnlimited() },
	{ value: "1500", label: t().bitrateMbps("1.5") },
	{ value: "4000", label: t().bitrateMbps("4") },
	{ value: "8000", label: t().bitrateMbps("8") },
	{ value: "20000", label: t().bitrateMbps("20") },
];

export function bitrateOptionsFor(current: string): ReadonlyArray<{ value: string; label: string }> {
	if (bitrateOptions.some((option) => option.value === current)) return bitrateOptions;
	return [...bitrateOptions, { value: current, label: current }];
}
