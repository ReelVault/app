import type { MetadataDetailsViewResponse } from "@reelvault/sdk/common";

export type DetailsUserProgress = MetadataDetailsViewResponse["userState"]["progress"];

type DetailsFileStatus = NonNullable<DetailsUserProgress>["fileProgress"][string];

export function resumePercent(progress: DetailsUserProgress, mediaFileId: string | undefined): number {
	if (progress === null || mediaFileId === undefined) return 0;
	const fileStatuses: Partial<Record<string, DetailsFileStatus>> = progress.fileProgress;
	const entry = fileStatuses[mediaFileId]?.progress ?? progress.progress;
	if (entry === null || entry.mediaFileId !== mediaFileId || entry.duration <= 0) return 0;
	return Math.min(100, (entry.position / entry.duration) * 100);
}

export function genreSummary(genres: ReadonlyArray<{ name: string }>): string {
	return genres
		.slice(0, 3)
		.map((genre) => genre.name)
		.join(", ");
}

export function initialsOf(name: string): string {
	return name
		.split(" ")
		.filter((part) => part.length > 0)
		.slice(0, 2)
		.map((part) => part.charAt(0).toUpperCase())
		.join("");
}
