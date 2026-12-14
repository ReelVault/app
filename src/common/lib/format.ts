import { currentMessageLocale, type MessageLocale } from "@/common/i18n/messages";

export function yearOf(releaseDate: string | null | undefined): string | undefined {
	if (releaseDate === undefined || releaseDate === null || releaseDate.length === 0) return undefined;
	return releaseDate.slice(0, 4);
}

const SHORT_DATE = new Intl.DateTimeFormat(currentMessageLocale());

/** App-locale date; the formatter is built once instead of per row. */
export function formatShortDate(value: Date | string | number): string {
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	return SHORT_DATE.format(date);
}

export function formatBirthday(birthday: string | null): string | undefined {
	if (birthday === null) return undefined;
	return formatShortDate(birthday) || undefined;
}

const DECIMAL_FORMATTERS = new Map<MessageLocale, Intl.NumberFormat>();

/** One-decimal number in the given locale (for example file sizes), so the separator follows the app language. */
export function formatDecimalForLocale(value: number, locale: MessageLocale): string {
	let formatter = DECIMAL_FORMATTERS.get(locale);
	if (formatter === undefined) {
		formatter = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
		DECIMAL_FORMATTERS.set(locale, formatter);
	}
	return formatter.format(value);
}

export function clampPercent(percentage: number): number {
	return Math.min(100, Math.max(0, percentage));
}
