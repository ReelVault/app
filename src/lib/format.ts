export function yearOf(releaseDate: string | null | undefined): string | undefined {
	if (releaseDate === undefined || releaseDate === null || releaseDate.length === 0) return undefined;
	return releaseDate.slice(0, 4);
}

export function formatBirthday(birthday: string | null): string | undefined {
	if (birthday === null) return undefined;
	const date = new Date(birthday);
	if (Number.isNaN(date.getTime())) return undefined;
	return date.toLocaleDateString();
}

export function clampPercent(percentage: number): number {
	return Math.min(100, Math.max(0, percentage));
}
