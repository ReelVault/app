import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/common/api/queries/query-keys";

/**
 * Refreshes every cache a watched-state change can affect: the title's details
 * row and progress, its card state, its series progress and Continue Watching.
 * Without a title (a history clear or an ids-only replay) the whole details and
 * series-progress prefixes are refreshed instead.
 */
export async function invalidateWatchedStateCaches(client: QueryClient, metadataId?: string): Promise<void> {
	const invalidations = [
		client.invalidateQueries({ queryKey: queryKeys.metadataStates }),
		client.invalidateQueries({ queryKey: queryKeys.continueWatching }),
	];
	if (metadataId !== undefined) {
		invalidations.push(
			client.invalidateQueries({ queryKey: queryKeys.details(metadataId), exact: true }),
			client.invalidateQueries({ queryKey: [...queryKeys.details(metadataId), "progress"] }),
			client.invalidateQueries({ queryKey: queryKeys.seriesProgress(metadataId) }),
		);
	} else {
		invalidations.push(client.invalidateQueries({ queryKey: ["details"] }), client.invalidateQueries({ queryKey: ["series-progress"] }));
	}
	await Promise.all(invalidations);
}

export type ContinueWatchingMutationAction = "watched" | "reset" | "dismiss";

/** Refreshes what a Continue Watching dialog action changed; marking watched and resetting progress share the full watched-state refresh. */
export async function invalidateContinueWatchingActionCaches(
	client: QueryClient,
	metadataId: string,
	action: ContinueWatchingMutationAction,
): Promise<void> {
	if (action === "watched" || action === "reset") {
		await invalidateWatchedStateCaches(client, metadataId);
		return;
	}
	await Promise.all([
		client.invalidateQueries({ queryKey: queryKeys.continueWatching }),
		client.invalidateQueries({ queryKey: queryKeys.details(metadataId) }),
	]);
}
