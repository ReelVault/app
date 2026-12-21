import { describe, expect, test } from "bun:test";

import {
	canSavePlaylistName,
	fetchAllPlaylistPages,
	movedPlaylistItemIds,
	PLAYLIST_NAME_MAX_LENGTH,
	playlistDetailFailure,
	playlistListErrorFocus,
} from "@/common/features/playlists/playlist-logic";

interface TestPage<T> {
	data: T[];
	page: number;
	total: number | null;
	hasMore: boolean;
	totalPages?: number;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveRead!: (value: T) => void;
	const promise = new Promise<T>((resolve) => {
		resolveRead = resolve;
	});
	return { promise, resolve: resolveRead };
}

function playlistItem(index: number): { id: string; position: number } {
	return { id: `item-${index}`, position: index };
}

describe("fetchAllPlaylistPages", () => {
	test("merges pages past the 500-item bound in server order", async () => {
		const firstPage = Array.from({ length: 500 }, (_, index) => playlistItem(index));
		const secondPage = [playlistItem(500), playlistItem(501)];
		const pages = new Map<number, TestPage<{ id: string; position: number }>>([
			[1, { data: firstPage, page: 1, total: 502, hasMore: true }],
			[2, { data: secondPage, page: 2, total: 502, hasMore: false }],
		]);
		const requested: number[] = [];

		const items = await fetchAllPlaylistPages((page) => {
			requested.push(page);
			return Promise.resolve(pages.get(page) ?? { data: [], page, total: 502, hasMore: false });
		});

		expect(requested).toEqual([1, 2]);
		expect(items).toHaveLength(502);
		expect(items[0]?.id).toBe("item-0");
		expect(items[499]?.id).toBe("item-499");
		expect(items[500]?.id).toBe("item-500");
		expect(items[501]?.id).toBe("item-501");
	});

	test("starts every page after the first in parallel when the first page announces totalPages", async () => {
		const page2 = deferred<TestPage<{ id: string; position: number }>>();
		const page3 = deferred<TestPage<{ id: string; position: number }>>();
		const requested: number[] = [];
		const fetched = fetchAllPlaylistPages((page) => {
			requested.push(page);
			if (page === 1) {
				return Promise.resolve({
					data: [playlistItem(0)],
					page: 1,
					total: 3,
					hasMore: true,
					totalPages: 3,
				});
			}
			return page === 2 ? page2.promise : page3.promise;
		});

		await Promise.resolve();
		await Promise.resolve();
		// Both remaining pages are requested before page 2 resolves.
		expect(requested).toEqual([1, 2, 3]);

		page3.resolve({ data: [playlistItem(2)], page: 3, total: 3, hasMore: false });
		page2.resolve({ data: [playlistItem(1)], page: 2, total: 3, hasMore: true });
		const items = await fetched;

		expect(items.map((item) => item.id)).toEqual(["item-0", "item-1", "item-2"]);
	});

	test("preserves the server-provided order instead of re-sorting by position", async () => {
		const items = await fetchAllPlaylistPages(() =>
			Promise.resolve({
				data: [
					{ id: "c", position: 2 },
					{ id: "a", position: 0 },
					{ id: "b", position: 1 },
				],
				page: 1,
				total: 3,
				hasMore: false,
			}),
		);

		expect(items.map((item) => item.id)).toEqual(["c", "a", "b"]);
	});

	test("returns the items of a single page and of an empty list", async () => {
		const single = await fetchAllPlaylistPages(() => Promise.resolve({ data: [playlistItem(0)], page: 1, total: 1, hasMore: false }));
		expect(single.map((item) => item.id)).toEqual(["item-0"]);

		const empty = await fetchAllPlaylistPages(() => Promise.resolve({ data: [], page: 1, total: 0, hasMore: false }));
		expect(empty).toEqual([]);
	});

	test("stops at the visible total even when the server still claims more", async () => {
		let calls = 0;
		const items = await fetchAllPlaylistPages(() => {
			calls++;
			return Promise.resolve({ data: [playlistItem(0), playlistItem(1)], page: 1, total: 2, hasMore: true });
		});

		expect(items.map((item) => item.id)).toEqual(["item-0", "item-1"]);
		expect(calls).toBe(1);
	});

	test("stops on an empty page instead of paging forever", async () => {
		let calls = 0;
		const items = await fetchAllPlaylistPages((page) => {
			calls++;
			return Promise.resolve({ data: page === 1 ? [playlistItem(0)] : [], page, total: null, hasMore: true });
		});

		expect(items.map((item) => item.id)).toEqual(["item-0"]);
		expect(calls).toBe(2);
	});

	test("rejects when the server answers a different page than requested", async () => {
		await expect(
			fetchAllPlaylistPages(() => Promise.resolve({ data: [playlistItem(0)], page: 99, total: null, hasMore: true })),
		).rejects.toThrow("page 99");
		await expect(
			fetchAllPlaylistPages((page) =>
				Promise.resolve(
					page === 1
						? { data: [playlistItem(0)], page: 1, total: 2, hasMore: true, totalPages: 2 }
						: { data: [playlistItem(1)], page: 9, total: 2, hasMore: false },
				),
			),
		).rejects.toThrow("page 9");
	});

	test("dedupes an id repeated across pages when the unique count still matches the total", async () => {
		const pages = new Map<number, TestPage<{ id: string; position: number }>>([
			[1, { data: [playlistItem(0), playlistItem(1)], page: 1, total: 3, hasMore: true }],
			// Offset shifted while paging: item-1 appears again, item-2 only on the last page.
			[2, { data: [playlistItem(1), playlistItem(2)], page: 2, total: 3, hasMore: false }],
		]);

		const items = await fetchAllPlaylistPages((page) => Promise.resolve(pages.get(page) ?? { data: [], page, total: 3, hasMore: false }));

		expect(items.map((item) => item.id)).toEqual(["item-0", "item-1", "item-2"]);
	});

	test("rejects when the merged unique count does not match the first-page total", async () => {
		// The duplicate pushed item-2 off the last page: unique count (2) falls short of the total (3).
		const short = new Map<number, TestPage<{ id: string; position: number }>>([
			[1, { data: [playlistItem(0), playlistItem(1)], page: 1, total: 3, hasMore: true }],
			[2, { data: [playlistItem(1)], page: 2, total: 3, hasMore: false }],
		]);

		await expect(
			fetchAllPlaylistPages((page) => Promise.resolve(short.get(page) ?? { data: [], page, total: 3, hasMore: false })),
		).rejects.toThrow("changed while paging");

		// More unique rows than the first page announced is likewise a changed list, never a silent merge.
		const over = new Map<number, TestPage<{ id: string; position: number }>>([
			[1, { data: [playlistItem(0)], page: 1, total: 2, hasMore: true }],
			[2, { data: [playlistItem(1), playlistItem(2)], page: 2, total: 3, hasMore: false }],
		]);

		await expect(
			fetchAllPlaylistPages((page) => Promise.resolve(over.get(page) ?? { data: [], page, total: 3, hasMore: false })),
		).rejects.toThrow("changed while paging");
	});

	test("a move over the merged list names every loaded item exactly once", async () => {
		const firstPage = Array.from({ length: 500 }, (_, index) => playlistItem(index));
		const items = await fetchAllPlaylistPages((page) =>
			Promise.resolve(
				page === 1
					? { data: firstPage, page: 1, total: 501, hasMore: true }
					: { data: [playlistItem(500)], page: 2, total: 501, hasMore: false },
			),
		);

		const moved = movedPlaylistItemIds(
			items.map((item) => item.id),
			"item-500",
			-1,
		);

		expect(moved).toHaveLength(501);
		expect(new Set(moved).size).toBe(501);
		expect(moved?.[499]).toBe("item-500");
		expect(moved?.[500]).toBe("item-499");
	});
});

describe("movedPlaylistItemIds", () => {
	test("moves an item up and down by one place", () => {
		expect(movedPlaylistItemIds(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
		expect(movedPlaylistItemIds(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
	});

	test("returns undefined at the ends and for an unknown item", () => {
		expect(movedPlaylistItemIds(["a", "b"], "a", -1)).toBeUndefined();
		expect(movedPlaylistItemIds(["a", "b"], "b", 1)).toBeUndefined();
		expect(movedPlaylistItemIds(["a", "b"], "missing", 1)).toBeUndefined();
	});

	test("does not mutate the input order", () => {
		const ids = ["a", "b", "c"];
		movedPlaylistItemIds(ids, "a", 1);
		expect(ids).toEqual(["a", "b", "c"]);
	});
});

describe("playlistDetailFailure", () => {
	test("a failed query with no data anywhere is the full error state", () => {
		expect(playlistDetailFailure({ playlistFailed: true, hasPlaylist: false, itemsFailed: false, itemCount: 0 })).toEqual({
			failed: true,
			staleError: false,
		});
		expect(playlistDetailFailure({ playlistFailed: false, hasPlaylist: false, itemsFailed: true, itemCount: 0 })).toEqual({
			failed: true,
			staleError: false,
		});
	});

	test("a failed items query is a full error even when the header loaded", () => {
		expect(playlistDetailFailure({ playlistFailed: false, hasPlaylist: true, itemsFailed: true, itemCount: 0 })).toEqual({
			failed: true,
			staleError: false,
		});
	});

	test("a failed query next to loaded data is only the stale banner", () => {
		expect(playlistDetailFailure({ playlistFailed: true, hasPlaylist: true, itemsFailed: false, itemCount: 3 })).toEqual({
			failed: false,
			staleError: true,
		});
		expect(playlistDetailFailure({ playlistFailed: false, hasPlaylist: false, itemsFailed: true, itemCount: 3 })).toEqual({
			failed: false,
			staleError: true,
		});
	});

	test("no failures means neither state", () => {
		expect(playlistDetailFailure({ playlistFailed: false, hasPlaylist: true, itemsFailed: false, itemCount: 3 })).toEqual({
			failed: false,
			staleError: false,
		});
	});
});

describe("playlistListErrorFocus", () => {
	test("a failed playlist list puts focus on the retry, not on cancel", () => {
		expect(playlistListErrorFocus(true)).toBe("retry");
	});

	test("without a failure cancel keeps focus", () => {
		expect(playlistListErrorFocus(false)).toBe("cancel");
	});
});

describe("canSavePlaylistName", () => {
	test("keeps names within the create/rename request schema bounds", () => {
		expect(PLAYLIST_NAME_MAX_LENGTH).toBe(200);
		expect(canSavePlaylistName("Favorites")).toBe(true);
		expect(canSavePlaylistName("x".repeat(PLAYLIST_NAME_MAX_LENGTH))).toBe(true);
	});

	test("rejects empty, whitespace-only and overlong names", () => {
		expect(canSavePlaylistName("")).toBe(false);
		expect(canSavePlaylistName("   ")).toBe(false);
		expect(canSavePlaylistName("x".repeat(PLAYLIST_NAME_MAX_LENGTH + 1))).toBe(false);
	});
});
