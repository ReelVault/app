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

interface CollectionScreenStateInput {
	headerFailed: boolean;
	hasHeaderData: boolean;
	itemsFailed: boolean;
	itemCount: number;
}

/**
 * The collection screens show a full-screen error when neither half produced
 * rows, and a stale-header note next to the grid otherwise. The stale note
 * stands down whenever the full-screen error does, so the two never stack.
 */
export function collectionScreenState({ headerFailed, hasHeaderData, itemsFailed, itemCount }: CollectionScreenStateInput): {
	failed: boolean;
	collectionStale: boolean;
} {
	const failed = (headerFailed && !hasHeaderData && itemCount === 0) || (itemsFailed && itemCount === 0);
	return {
		failed,
		collectionStale: !failed && headerFailureVisible({ queryFailed: headerFailed, hasHeaderData, itemCount }),
	};
}
