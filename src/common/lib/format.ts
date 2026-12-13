export function yearOf(releaseDate: string | null | undefined): string | undefined {
	if (releaseDate === undefined || releaseDate === null || releaseDate.length === 0) return undefined;
	return releaseDate.slice(0, 4);
}

const SHORT_DATE = new Intl.DateTimeFormat();

/** Device-locale date; the formatter is built once instead of per row. */
export function formatShortDate(value: Date | string | number): string {
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	return SHORT_DATE.format(date);
}

export function formatBirthday(birthday: string | null): string | undefined {
	if (birthday === null) return undefined;
	return formatShortDate(birthday) || undefined;
}

export function clampPercent(percentage: number): number {
	return Math.min(100, Math.max(0, percentage));
}
