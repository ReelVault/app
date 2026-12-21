import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/common/api/queries/query-keys";
import { invalidateWatchedStateCaches } from "@/common/features/details/watched-state-invalidations";

import { isSpuriousEnd } from "./player-logic";

/**
 * Refreshes what a playback finish or a saved position changed. With a title the
 * watched-state invalidation covers details, cards, series progress and Continue
 * Watching; before the title is known only Continue Watching can be refreshed.
 */
export async function invalidatePlaybackCaches(client: QueryClient, metadataId: string | undefined): Promise<void> {
	if (metadataId === undefined) {
		await client.invalidateQueries({ queryKey: queryKeys.continueWatching });
		return;
	}
	await invalidateWatchedStateCaches(client, metadataId);
}

/** Refreshes the played title once its final position save has landed. */
export async function invalidatePlaybackCachesAfterSave(
	client: QueryClient,
	metadataId: string | undefined,
	saved: Promise<unknown>,
): Promise<void> {
	await saved;
	await invalidatePlaybackCaches(client, metadataId);
}

interface PlaybackCompletionOptions {
	client: QueryClient;
	metadataId: string | undefined;
	completePlayback: () => Promise<void>;
}

export interface FinishPlaybackOptions extends PlaybackCompletionOptions {
	close: () => void;
}

/** Marks the title watched and closes the player, refreshing the caches the mark changed. */
export async function finishPlayback(options: FinishPlaybackOptions): Promise<void> {
	const watched = options.completePlayback();
	options.close();
	await watched;
	await invalidatePlaybackCaches(options.client, options.metadataId);
}

export interface EndPlaybackOptions extends PlaybackCompletionOptions {
	shownDuration: number;
	currentSeconds: number;
	setEnded: (ended: boolean) => void;
	setPaused: (paused: boolean) => void;
	onEnd?: (() => void) | undefined;
	autoplayNext: boolean;
	nextEpisode: { mediaFileId: string } | null;
	playNext: () => void;
}

/**
 * The end-of-file path shared by the phone and TV players: a spurious end (a
 * truncated playlist) is ignored, a real one marks the title watched, refreshes
 * its caches and advances to the next episode when autoplay asks for it.
 */
export async function endPlayback(options: EndPlaybackOptions): Promise<void> {
	if (isSpuriousEnd(options.shownDuration, options.currentSeconds)) return;
	options.setEnded(true);
	options.setPaused(true);
	options.onEnd?.();
	const watched = options.completePlayback();
	if (options.autoplayNext && options.nextEpisode !== null) options.playNext();
	await watched;
	await invalidatePlaybackCaches(options.client, options.metadataId);
}
