import { describe, expect, test } from "bun:test";
import {
	movedPlaylistItemIds,
	playlistDetailFailure,
	playlistListErrorFocus,
	sortedPlaylistItems,
} from "@/common/features/playlists/playlist-logic";

describe("sortedPlaylistItems", () => {
	test("orders items by position", () => {
		const items = [
			{ id: "c", position: 2 },
			{ id: "a", position: 0 },
			{ id: "b", position: 1 },
		];
		expect(sortedPlaylistItems(items).map((item) => item.id)).toEqual(["a", "b", "c"]);
	});

	test("does not mutate the input order", () => {
		const items = [
			{ id: "c", position: 2 },
			{ id: "a", position: 0 },
		];
		sortedPlaylistItems(items);
		expect(items.map((item) => item.id)).toEqual(["c", "a"]);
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
