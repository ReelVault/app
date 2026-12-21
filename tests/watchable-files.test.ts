import { describe, expect, test } from "bun:test";

import { WATCHED_HISTORY_MAX_BULK_IDS } from "@reelvault/sdk/common";

import { chunkWatchableFileIds, fetchWatchableFileIds, watchableEpisodesQuery } from "@/common/features/details/watchable-files";

describe("watchableEpisodesQuery", () => {
	test("asks for every episode of the series with only the id and media file ids", () => {
		expect(watchableEpisodesQuery("show-1", undefined)).toEqual({
			metadataId: "show-1",
			fields: "id,mediaFiles.id",
			include: ["mediaFiles"],
			sortBy: "episodeNumber",
			sortOrder: "asc",
			limit: 500,
		});
		expect(watchableEpisodesQuery("show-1", "cursor-1")).toMatchObject({ metadataId: "show-1", cursor: "cursor-1" });
	});
});

describe("fetchWatchableFileIds", () => {
	test("pages every episode and flattens its media file ids in server order", async () => {
		const cursors: Array<string | undefined> = [];
		const client = {
			episodes: {
				list: (query: { cursor?: string | undefined }) => {
					cursors.push(query.cursor);
					return Promise.resolve(
						query.cursor === undefined
							? {
									page: 1,
									limit: 500,
									total: null,
									totalPages: 1,
									hasMore: true,
									nextCursor: "cursor-1",
									data: [
										{
											id: "ep-1",
											mediaFiles: [{ id: "file-a" }, { id: "file-b" }],
										},
									],
								}
							: {
									page: 1,
									limit: 500,
									total: null,
									totalPages: 1,
									hasMore: false,
									data: [{ id: "ep-2", mediaFiles: [{ id: "file-c" }] }],
								},
					);
				},
			},
		} as unknown as Parameters<typeof fetchWatchableFileIds>[1];

		expect(await fetchWatchableFileIds("show-1", client)).toEqual(["file-a", "file-b", "file-c"]);
		expect(cursors).toEqual([undefined, "cursor-1"]);
	});

	test("returns no ids when the series has no episodes", async () => {
		const client = {
			episodes: {
				list: () => Promise.resolve({ page: 1, limit: 500, total: 0, totalPages: 0, hasMore: false, data: [] }),
			},
		} as unknown as Parameters<typeof fetchWatchableFileIds>[1];

		expect(await fetchWatchableFileIds("show-empty", client)).toEqual([]);
	});
});

describe("chunkWatchableFileIds", () => {
	test("splits 501 ids at the SDK contract limit while preserving their order", () => {
		const ids = Array.from({ length: 501 }, (_unused, index) => `file-${index}`);

		const chunks = chunkWatchableFileIds(ids);

		expect(WATCHED_HISTORY_MAX_BULK_IDS).toBe(500);
		expect(chunks.map((chunk) => chunk.length)).toEqual([500, 1]);
		expect(chunks.flat()).toEqual(ids);
		expect(chunks[1]).toEqual(["file-500"]);
	});

	test("keeps a list within the limit in one chunk and an empty list in none", () => {
		expect(chunkWatchableFileIds(["file-1", "file-2"])).toEqual([["file-1", "file-2"]]);
		expect(chunkWatchableFileIds([])).toEqual([]);
	});
});
