import { describe, expect, test } from "bun:test";
import { movedPlaylistItemIds } from "@/common/features/playlists/playlist-logic";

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
