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

interface HeaderFailureInput {
	queryFailed: boolean;
	hasHeaderData: boolean;
	itemCount: number;
}

/**
 * A header query can fail while the items grid loads fine (or the other way round): the failure
 * stays visible next to the grid whenever either half has data, instead of vanishing with the
 * missing header or hiding behind a full-screen error.
 */
export function headerFailureVisible({ queryFailed, hasHeaderData, itemCount }: HeaderFailureInput): boolean {
	return staleErrorVisible({ queryFailed, hasData: hasHeaderData || itemCount > 0 });
}
