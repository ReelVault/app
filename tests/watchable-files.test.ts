import { describe, expect, test } from "bun:test";
import { fetchWatchableFileIds, watchableEpisodesQuery } from "@/common/features/details/watchable-files";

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
