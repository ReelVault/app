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

export function withProgressWatched<T extends { isWatched: boolean }>(progress: T | undefined, isWatched: boolean): T | undefined {
	if (progress === undefined) return progress;
	return { ...progress, isWatched };
}

export function withProgressRating<T extends { rating: number | null }>(progress: T | undefined, rating: number | null): T | undefined {
	if (progress === undefined) return progress;
	return { ...progress, rating };
}
