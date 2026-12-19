import { useState } from "react";

export interface QueryRetryLatchInput {
	loading: boolean;
	failed: boolean;
	failedBefore: boolean;
	/** The query identity changed since the failure latched: that failure is not this query's. */
	resetKeyChanged?: boolean;
}

/**
 * Whether a failure stays latched after this render. A refetch of a query with no data goes back
 * to pending in React Query (loading true, failed false), so the latch is the only trace that
 * the loading state is a retry of a failure rather than a first load. It clears once the query
 * settles without loading and without failing (success or a genuinely empty result), and when
 * the query identity changed: a new query's first load is not a retry of the old query's failure.
 */
export function retryLatchAfter({ loading, failed, failedBefore, resetKeyChanged = false }: QueryRetryLatchInput): boolean {
	if (failed) return true;
	return loading && !resetKeyChanged ? failedBefore : false;
}

export function retryVisibleAfterFailure(input: QueryRetryLatchInput): boolean {
	return input.failed || retryLatchAfter(input);
}

/**
 * Scopes a reset key to the active identity: server and profile. Switching servers or profiles
 * clears the query cache but keeps the same query keys (and, for a profile switch, the same
 * server), so a failure latched on the previous identity would otherwise show as a retry during
 * the new identity's first load of the same query.
 */
export function retryResetKeyWithIdentity(serverUrl: string | undefined, profileId: string | undefined, resetKey?: string): string {
	return `${serverUrl ?? ""}|${profileId ?? ""}|${resetKey ?? ""}`;
}

/**
 * Keeps the error state's retry button mounted (and focusable) while its refetch is in flight:
 * the button the user just pressed must not unmount under the D-pad until the server answers.
 * `resetKey` is the query's identity (its key, serialized by the consumer): changing it drops a
 * latch left by the previous query, so a new query's first load never shows a retry it did not earn.
 */
export function useRetryAfterFailure(loading: boolean, failed: boolean, resetKey?: string): boolean {
	const [latchState, setLatchState] = useState(() => ({ failedBefore: false, resetKey }));
	const resetKeyChanged = latchState.resetKey !== resetKey;
	const latch = retryLatchAfter({ loading, failed, failedBefore: latchState.failedBefore, resetKeyChanged });
	if (resetKeyChanged || latch !== latchState.failedBefore) setLatchState({ failedBefore: latch, resetKey });
	return retryVisibleAfterFailure({ loading, failed, failedBefore: latch });
}
