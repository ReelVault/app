import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { playerBufferingForStatus, playerHorizontalPadding, playerLoadingVisible } from "@/common/features/player/player-layout";
import { sheetListMaxHeight } from "@/platforms/phone/ui/sheet-layout";

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("player horizontal safe-area padding", () => {
	test("keeps the base padding when the device has no side inset", () => {
		expect(playerHorizontalPadding({ left: 0, right: 0 }, 20)).toEqual({ paddingLeft: 20, paddingRight: 20 });
	});

	test("uses the larger notch inset on each edge independently", () => {
		expect(playerHorizontalPadding({ left: 47, right: 0 }, 20)).toEqual({ paddingLeft: 47, paddingRight: 20 });
		expect(playerHorizontalPadding({ left: 0, right: 59 }, 20)).toEqual({ paddingLeft: 20, paddingRight: 59 });
		expect(playerHorizontalPadding({ left: 8, right: 12 }, 20)).toEqual({ paddingLeft: 20, paddingRight: 20 });
	});

	test("the player controls apply the safe padding to the top bar, bottom bar and skip action", () => {
		const source = compactSource("src/platforms/phone/ui/player/player-controls.tsx");
		expect(source).toContain("playerHorizontalPadding(insets,layout.screenX)");
		expect(source).toContain("paddingTop:insets.top+10,...horizontal");
		expect(source).toContain("paddingBottom:insets.bottom+12,...horizontal");
		expect(source).toContain("right:Math.max(layout.screenX,insets.right)");
	});

	test("the next-episode action uses the same right safe-area offset", () => {
		const button = compactSource("src/platforms/phone/ui/player/next-episode-button.tsx");
		expect(button).toContain("right:Math.max(layout.screenX,insets.right)");
		const screen = compactSource("src/platforms/phone/screens/player/[mediaFileId].tsx");
		expect(screen).toContain("onPress={()=>playNextEpisode(router,nextEpisode)}insets={insets}/>");
	});
});

describe("option sheet height", () => {
	test("caps the list at 420px on tall screens", () => {
		expect(sheetListMaxHeight(800)).toBe(420);
		expect(sheetListMaxHeight(700)).toBe(420);
	});

	test("shrinks the list to fit a short landscape window", () => {
		expect(sheetListMaxHeight(360)).toBe(216);
		expect(sheetListMaxHeight(320)).toBe(192);
		expect(sheetListMaxHeight(540)).toBe(324);
	});

	test("does not return a negative height for degenerate window sizes", () => {
		expect(sheetListMaxHeight(0)).toBe(0);
		expect(sheetListMaxHeight(-10)).toBe(0);
		expect(sheetListMaxHeight(Number.NaN)).toBe(0);
	});

	test("both sheet lists derive their max height from the window dimensions", () => {
		const optionSheet = compactSource("src/platforms/phone/ui/option-sheet.tsx");
		expect(optionSheet).toContain("useWindowDimensions()");
		expect(optionSheet).toContain("maxHeight:sheetListMaxHeight(windowHeight)");
		const addToPlaylist = compactSource("src/platforms/phone/ui/details/add-to-playlist.tsx");
		expect(addToPlaylist).toContain("useWindowDimensions()");
		expect(addToPlaylist).toContain("maxHeight:sheetListMaxHeight(windowHeight)");
	});
});

describe("player buffering indicator", () => {
	test("engine status loading means buffering; ready, idle and error do not", () => {
		expect(playerBufferingForStatus("loading")).toBe(true);
		expect(playerBufferingForStatus("readyToPlay")).toBe(false);
		expect(playerBufferingForStatus("idle")).toBe(false);
		expect(playerBufferingForStatus("error")).toBe(false);
	});

	test("loading stays visible until the session and engine are ready and during a rebuffer", () => {
		expect(playerLoadingVisible({ sessionReady: false, buffering: false, hasError: false })).toBe(true);
		expect(playerLoadingVisible({ sessionReady: true, buffering: true, hasError: false })).toBe(true);
		expect(playerLoadingVisible({ sessionReady: true, buffering: false, hasError: false })).toBe(false);
		expect(playerLoadingVisible({ sessionReady: false, buffering: true, hasError: true })).toBe(false);
		expect(playerLoadingVisible({ sessionReady: true, buffering: true, hasError: true })).toBe(false);
	});

	test("the engine reports buffering changes from statusChange and both players render the overlay", () => {
		const engine = compactSource("src/common/features/player/video-engine.tsx");
		expect(engine).toContain("onBufferingChangeRef.current?.(playerBufferingForStatus(status))");
		expect(engine).toContain("onBufferingChangeRef.current?.(true)");

		const phone = compactSource("src/platforms/phone/screens/player/[mediaFileId].tsx");
		expect(phone).toContain("onBufferingChange={handleBufferingChange}");
		expect(phone).toContain("playerLoadingVisible({");
		expect(phone).toContain("buffering:engineBuffering");

		const tv = compactSource("src/platforms/tv/screens/player/[mediaFileId].tsx");
		expect(tv).toContain("onBufferingChange={handleBufferingChange}");
		expect(tv).toContain("playerLoadingVisible({");
		expect(tv).toContain("buffering:engineBuffering");
	});
});
