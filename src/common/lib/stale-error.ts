interface StaleErrorInput {
	queryFailed: boolean;
	hasData: boolean;
}

/**
 * Loaded data survives a failed refetch, so the screen shows stale rows: say so, with a retry,
 * instead of presenting them as fresh. Without data the full error state stands instead.
 */
export function staleErrorVisible({ queryFailed, hasData }: StaleErrorInput): boolean {
	return queryFailed && hasData;
}
