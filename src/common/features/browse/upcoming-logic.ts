interface UpcomingLabelsItem {
	type: string;
	airDate?: string | null;
	year: number | null;
	seasonNumber: number | null;
	episodeNumber: number | null;
}

/** The date and episode labels an upcoming row shows, shared by the phone card and the TV grid subtitle. */
export function upcomingItemLabels(item: UpcomingLabelsItem): { dateLabel: string | undefined; episodeLabel: string | undefined } {
	const dateLabel = item.airDate ?? (item.year !== null ? String(item.year) : undefined);
	const episodeLabel =
		item.type === "episode" && item.seasonNumber !== null && item.episodeNumber !== null
			? `S${item.seasonNumber}:E${item.episodeNumber}`
			: undefined;
	return { dateLabel, episodeLabel };
}
