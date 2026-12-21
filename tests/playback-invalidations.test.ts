import { describe, expect, test } from "bun:test";

import { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/common/api/queries/query-keys";
import {
	endPlayback,
	finishPlayback,
	invalidatePlaybackCaches,
	invalidatePlaybackCachesAfterSave,
} from "@/common/features/player/playback-invalidations";

const METADATA_ID = "meta-1";
const DETAILS_MEDIA_FILES = [...queryKeys.details(METADATA_ID), "media-files"] as const;
const DETAILS_SEASON_EPISODES = [...queryKeys.details(METADATA_ID), "seasons", "season-1", "episodes"] as const;

function seededClient(): QueryClient {
	const client = new QueryClient();
	client.setQueryData(queryKeys.details(METADATA_ID), { id: METADATA_ID });
	client.setQueryData([...queryKeys.details(METADATA_ID), "progress"], { progress: null });
	client.setQueryData(DETAILS_MEDIA_FILES, { data: [] });
	client.setQueryData(DETAILS_SEASON_EPISODES, { data: [] });
	client.setQueryData(queryKeys.metadataStates, { data: [] });
	client.setQueryData(queryKeys.continueWatching, { data: [] });
	client.setQueryData(queryKeys.details("meta-other"), { id: "meta-other" });
	return client;
}

function invalidated(client: QueryClient, key: readonly string[]): boolean {
	return client.getQueryState([...key])?.isInvalidated === true;
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
	let settle: () => void = () => undefined;
	const promise = new Promise<void>((resolve) => {
		settle = resolve;
	});
	return { promise, resolve: settle };
}

function expectDetailsChildrenUntouched(client: QueryClient): void {
	expect(invalidated(client, DETAILS_MEDIA_FILES)).toBe(false);
	expect(invalidated(client, DETAILS_SEASON_EPISODES)).toBe(false);
}

describe("invalidatePlaybackCaches", () => {
	test("refreshes Continue Watching and the played title's progress, details row and card state", async () => {
		const client = seededClient();

		await invalidatePlaybackCaches(client, METADATA_ID);

		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(true);
		expect(invalidated(client, queryKeys.details(METADATA_ID))).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.details("meta-other"))).toBe(false);
		expectDetailsChildrenUntouched(client);
	});

	test("without a title only Continue Watching is refreshed", async () => {
		const client = seededClient();

		await invalidatePlaybackCaches(client, undefined);

		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expect(invalidated(client, queryKeys.details(METADATA_ID))).toBe(false);
		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(false);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(false);
	});
});

describe("finishPlayback", () => {
	test("marks the title watched, closes the player and refreshes only after the watched write lands", async () => {
		const client = seededClient();
		const events: string[] = [];
		const watched = deferred();

		const finishing = finishPlayback({
			client,
			metadataId: METADATA_ID,
			completePlayback: () => {
				events.push("complete");
				return watched.promise;
			},
			close: () => events.push("close"),
		});
		await Promise.resolve();

		expect(events).toEqual(["complete", "close"]);
		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(false);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(false);

		watched.resolve();
		await finishing;

		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(true);
		expect(invalidated(client, queryKeys.details(METADATA_ID))).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expectDetailsChildrenUntouched(client);
	});
});

describe("endPlayback", () => {
	test("a real end marks the title watched, autoplays next and refreshes only after the watched write lands", async () => {
		const client = seededClient();
		const events: string[] = [];
		const watched = deferred();

		const ending = endPlayback({
			client,
			metadataId: METADATA_ID,
			shownDuration: 600,
			currentSeconds: 600,
			setEnded: (ended) => events.push(`ended:${ended}`),
			setPaused: (paused) => events.push(`paused:${paused}`),
			onEnd: () => events.push("end-ui"),
			completePlayback: () => {
				events.push("complete");
				return watched.promise;
			},
			autoplayNext: true,
			nextEpisode: { mediaFileId: "file-next" },
			playNext: () => events.push("next"),
		});
		await Promise.resolve();

		expect(events).toEqual(["ended:true", "paused:true", "end-ui", "complete", "next"]);
		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(false);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(false);

		watched.resolve();
		await ending;

		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(true);
		expect(invalidated(client, queryKeys.details(METADATA_ID))).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expectDetailsChildrenUntouched(client);
	});

	test("a spurious end from a partial playlist changes nothing", async () => {
		const client = seededClient();
		const events: string[] = [];

		await endPlayback({
			client,
			metadataId: METADATA_ID,
			shownDuration: 600,
			currentSeconds: 120,
			setEnded: () => events.push("ended"),
			setPaused: () => events.push("paused"),
			completePlayback: () => {
				events.push("complete");
				return Promise.resolve();
			},
			autoplayNext: true,
			nextEpisode: { mediaFileId: "file-next" },
			playNext: () => events.push("next"),
		});

		expect(events).toEqual([]);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(false);
		expect(invalidated(client, queryKeys.details(METADATA_ID))).toBe(false);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(false);
	});
});

describe("invalidatePlaybackCachesAfterSave", () => {
	test("refreshes the title only after the unmount progress save settles", async () => {
		const client = seededClient();
		let resolveSave: () => void = () => undefined;
		const saved = new Promise<void>((resolve) => {
			resolveSave = resolve;
		});

		const refreshed = invalidatePlaybackCachesAfterSave(client, METADATA_ID, saved);
		await Promise.resolve();
		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(false);

		resolveSave();
		await refreshed;

		expect(invalidated(client, [...queryKeys.details(METADATA_ID), "progress"])).toBe(true);
		expect(invalidated(client, queryKeys.details(METADATA_ID))).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
	});
});
