import { useState } from "react";

export interface QueryRetryLatchInput {
	loading: boolean;
	failed: boolean;
	failedBefore: boolean;
}

/**
 * Whether a failure stays latched after this render. A refetch of a query with no data goes back
 * to pending in React Query (loading true, failed false), so the latch is the only trace that
 * the loading state is a retry of a failure rather than a first load. It clears once the query
 * settles without loading and without failing (success or a genuinely empty result).
 */
export function retryLatchAfter({ loading, failed, failedBefore }: QueryRetryLatchInput): boolean {
	if (failed) return true;
	return loading ? failedBefore : false;
}

export function retryVisibleAfterFailure(input: QueryRetryLatchInput): boolean {
	return input.failed || retryLatchAfter(input);
}

/**
 * Keeps the error state's retry button mounted (and focusable) while its refetch is in flight:
 * the button the user just pressed must not unmount under the D-pad until the server answers.
 */
export function useRetryAfterFailure(loading: boolean, failed: boolean): boolean {
	const [failedBefore, setFailedBefore] = useState(false);
	const latch = retryLatchAfter({ loading, failed, failedBefore });
	if (latch !== failedBefore) setFailedBefore(latch);
	return retryVisibleAfterFailure({ loading, failed, failedBefore: latch });
}
