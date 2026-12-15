/**
 * Pure cache rewrites for optimistic mutations. Each returns the input unchanged
 * when the cached shape is absent, so callers snapshot before the rewrite and
 * restore the snapshot when the server definitively refuses the mutation.
 */
export function withDefaultListState<T extends { state?: { inDefaultList: boolean } }>(
	details: T | undefined,
	inDefaultList: boolean,
): T | undefined {
	if (details?.state === undefined) return details;
	return { ...details, state: { ...details.state, inDefaultList } };
}

interface WatchStateFields {
	status: string;
	progressPercent: number | null;
}

export function withWatchedState<T extends { state: WatchStateFields }>(
	details: T,
	watched: boolean,
): Omit<T, "state"> & { state: Omit<T["state"], keyof WatchStateFields> & WatchStateFields };
export function withWatchedState<T extends { state?: WatchStateFields }>(details: T | undefined, watched: boolean): T | undefined;
export function withWatchedState(
	details: { state?: WatchStateFields } | undefined,
	watched: boolean,
): { state?: WatchStateFields } | undefined {
	if (details?.state === undefined) return details;
	return {
		...details,
		state: { ...details.state, status: watched ? "watched" : "unwatched", progressPercent: null },
	};
}

export function withProgressRating<T extends { rating: number | null }>(progress: T | undefined, rating: number | null): T | undefined {
	if (progress === undefined) return progress;
	return { ...progress, rating };
}

interface MetadataStateRow {
	id: string;
	state?: { inDefaultList: boolean } | undefined;
}

/** Rewrites one title's `inDefaultList` inside a metadata state list response, leaving other rows untouched. */
export function withMetadataStates<T extends { data: MetadataStateRow[] }>(
	page: T | undefined,
	metadataId: string,
	inDefaultList: boolean,
): T | undefined {
	if (page === undefined) return page;
	const data = page.data.map((row) => {
		if (row.id !== metadataId || row.state === undefined) return row;
		return { ...row, state: { ...row.state, inDefaultList } };
	});
	return data.some((row, index) => row !== page.data[index]) ? { ...page, data } : page;
}
