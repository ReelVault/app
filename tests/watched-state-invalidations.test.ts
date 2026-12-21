import { describe, expect, test } from "bun:test";

import { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/common/api/queries/query-keys";
import {
	invalidateContinueWatchingActionCaches,
	invalidateWatchedStateCaches,
} from "@/common/features/details/watched-state-invalidations";

const METADATA_ID = "meta-1";
const DETAILS = queryKeys.details(METADATA_ID);
const DETAILS_PROGRESS = [...DETAILS, "progress"];
const DETAILS_MEDIA_FILES = [...DETAILS, "media-files"];
const SERIES_PROGRESS = queryKeys.seriesProgress(METADATA_ID);

function seededClient(): QueryClient {
	const client = new QueryClient();
	client.setQueryData(DETAILS, { id: METADATA_ID });
	client.setQueryData(DETAILS_PROGRESS, { progress: null });
	client.setQueryData(DETAILS_MEDIA_FILES, { data: [] });
	client.setQueryData(SERIES_PROGRESS, { watched: 1, total: 2 });
	client.setQueryData(queryKeys.metadataStates, { data: [] });
	client.setQueryData(queryKeys.continueWatching, { data: [] });
	client.setQueryData(queryKeys.details("meta-other"), { id: "meta-other" });
	client.setQueryData(queryKeys.seriesProgress("meta-other"), { watched: 0, total: 1 });
	return client;
}

function invalidated(client: QueryClient, key: readonly string[]): boolean {
	return client.getQueryState([...key])?.isInvalidated === true;
}

describe("invalidateWatchedStateCaches", () => {
	test("refreshes the title, cards, series progress and Continue Watching without touching its other detail sections", async () => {
		const client = seededClient();

		await invalidateWatchedStateCaches(client, METADATA_ID);

		expect(invalidated(client, DETAILS)).toBe(true);
		expect(invalidated(client, DETAILS_PROGRESS)).toBe(true);
		expect(invalidated(client, SERIES_PROGRESS)).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expect(invalidated(client, DETAILS_MEDIA_FILES)).toBe(false);
		expect(invalidated(client, queryKeys.details("meta-other"))).toBe(false);
		expect(invalidated(client, queryKeys.seriesProgress("meta-other"))).toBe(false);
	});

	test("without a title refreshes every title's watched state, matching a history clear", async () => {
		const client = seededClient();

		await invalidateWatchedStateCaches(client);

		expect(invalidated(client, DETAILS)).toBe(true);
		expect(invalidated(client, DETAILS_PROGRESS)).toBe(true);
		expect(invalidated(client, SERIES_PROGRESS)).toBe(true);
		expect(invalidated(client, queryKeys.details("meta-other"))).toBe(true);
		expect(invalidated(client, queryKeys.seriesProgress("meta-other"))).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
	});
});

describe("invalidateContinueWatchingActionCaches", () => {
	test("marking watched refreshes the title, cards, series progress and Continue Watching", async () => {
		const client = seededClient();

		await invalidateContinueWatchingActionCaches(client, METADATA_ID, "watched");

		expect(invalidated(client, DETAILS)).toBe(true);
		expect(invalidated(client, DETAILS_PROGRESS)).toBe(true);
		expect(invalidated(client, SERIES_PROGRESS)).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expect(invalidated(client, queryKeys.details("meta-other"))).toBe(false);
	});

	test("resetting progress refreshes the title, cards, series progress and Continue Watching like watched", async () => {
		const client = seededClient();

		await invalidateContinueWatchingActionCaches(client, METADATA_ID, "reset");

		expect(invalidated(client, DETAILS)).toBe(true);
		expect(invalidated(client, DETAILS_PROGRESS)).toBe(true);
		expect(invalidated(client, SERIES_PROGRESS)).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expect(invalidated(client, queryKeys.details("meta-other"))).toBe(false);
		expect(invalidated(client, queryKeys.seriesProgress("meta-other"))).toBe(false);
	});

	test("dismissing refreshes Continue Watching and the title details only", async () => {
		const client = seededClient();

		await invalidateContinueWatchingActionCaches(client, METADATA_ID, "dismiss");

		expect(invalidated(client, DETAILS)).toBe(true);
		expect(invalidated(client, DETAILS_PROGRESS)).toBe(true);
		expect(invalidated(client, queryKeys.continueWatching)).toBe(true);
		expect(invalidated(client, queryKeys.metadataStates)).toBe(false);
		expect(invalidated(client, SERIES_PROGRESS)).toBe(false);
	});
});
